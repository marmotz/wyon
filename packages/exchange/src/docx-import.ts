import { diffWords } from 'diff';
import { XMLParser } from 'fast-xml-parser';
import JSZip from 'jszip';
import { EXPORT_ID_PROPERTY, textIdFromBookmark } from './bookmarks.js';
import type { ExportSnapshot } from './docx-export.js';

export interface ImportedChange {
  readonly kind: 'insertion' | 'deletion' | 'replacement';
  readonly author: string;
  readonly date: string;
  readonly before: string;
  readonly after: string;
  /** Text the change belongs to, null when it could not be attached. */
  readonly textId: string | null;
  readonly how: 'bookmark' | 'text-match' | 'none';
  /** Paragraph as it was when exported (deletions kept, insertions dropped; a footnote is `[^]`). */
  readonly paragraph: string;
  /** Where the change starts inside `paragraph`. */
  readonly offset: number;
}

export interface ImportedComment {
  readonly id: string;
  readonly author: string;
  readonly date: string;
  readonly text: string;
  readonly anchor: string;
  readonly parentId?: string;
  readonly resolved: boolean;
  readonly textId: string | null;
  readonly how: 'bookmark' | 'text-match' | 'none';
}

export interface UntrackedChange {
  readonly textId: string;
  readonly before: string;
  readonly after: string;
  /** Up to 40 characters of the exported text just before the change, to place it. */
  readonly prefix: string;
}

export interface ImportResult {
  readonly exportId: string | null;
  readonly authors: readonly { readonly name: string; readonly changes: number; readonly comments: number }[];
  readonly changes: readonly ImportedChange[];
  readonly comments: readonly ImportedComment[];
  readonly untracked: readonly UntrackedChange[];
  /** Feedback that could not be attached to any text (D93: placed by hand by the author). */
  readonly unattached: { readonly changes: number; readonly comments: number };
}

type Node = Record<string, unknown>;

const parser = new XMLParser({
  preserveOrder: true,
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  trimValues: false,
  parseTagValue: false,
  parseAttributeValue: false,
});

const tagOf = (node: Node): string => Object.keys(node).find((k) => k !== ':@') ?? '';
const kids = (node: Node): Node[] => (node[tagOf(node)] as Node[] | undefined) ?? [];
const attr = (node: Node, name: string): string => ((node[':@'] as Record<string, string> | undefined)?.[`@_${name}`] ?? '');

function textOf(nodes: Node[]): string {
  let out = '';
  for (const node of nodes) {
    const tag = tagOf(node);
    if (tag === '#text') {
      out += String(node['#text']);
    } else if (tag === 'w:t' || tag === 'w:delText') {
      out += textOf(kids(node));
    } else if (tag === 'w:tab') {
      out += '\t';
    } else if (tag === 'w:br') {
      out += '\n';
    }
  }
  return out;
}

interface Piece {
  readonly type: 'text' | 'ins' | 'del';
  readonly text: string;
  readonly author: string;
  readonly date: string;
}

interface ParsedParagraph {
  readonly pieces: Piece[];
  readonly bookmarks: string[];
  /** comment id -> text covered by its range inside this paragraph */
  readonly commentAnchors: Map<string, string>;
  readonly isTextTitle: boolean;
  /** A Word heading without a WYON bookmark: a section title, it ends the current text. */
  readonly isSectionHeading: boolean;
  /** Text as it was when exported: deletions kept, insertions dropped. */
  readonly original: string;
}

function parseParagraph(paragraph: Node): ParsedParagraph {
  const pieces: Piece[] = [];
  const bookmarks: string[] = [];
  const open = new Set<string>();
  const anchors = new Map<string, string>();

  const add = (piece: Piece): void => {
    if (piece.text === '') {
      return;
    }
    pieces.push(piece);
    if (piece.type !== 'ins') {
      for (const id of open) {
        anchors.set(id, (anchors.get(id) ?? '') + piece.text);
      }
    }
  };

  const walk = (nodes: Node[], ctx: { type: Piece['type']; author: string; date: string }): void => {
    for (const node of nodes) {
      const tag = tagOf(node);
      if (tag === 'w:pPr' || tag === 'w:rPr' || tag === '#text') {
        continue;
      }
      if (tag === 'w:bookmarkStart') {
        bookmarks.push(attr(node, 'w:name'));
      } else if (tag === 'w:commentRangeStart') {
        open.add(attr(node, 'w:id'));
        anchors.set(attr(node, 'w:id'), '');
      } else if (tag === 'w:commentRangeEnd') {
        open.delete(attr(node, 'w:id'));
      } else if (tag === 'w:ins') {
        walk(kids(node), { type: 'ins', author: attr(node, 'w:author'), date: attr(node, 'w:date') });
      } else if (tag === 'w:del') {
        walk(kids(node), { type: 'del', author: attr(node, 'w:author'), date: attr(node, 'w:date') });
      } else if (tag === 'w:r') {
        const children = kids(node);
        const hasNote = children.some((c) => tagOf(c) === 'w:footnoteReference');
        const text = textOf(children) + (hasNote ? '[^]' : '');
        add({ type: ctx.type, text, author: ctx.author, date: ctx.date });
      } else {
        // hyperlinks, smart tags, content controls...: look inside
        walk(kids(node), ctx);
      }
    }
  };
  walk(kids(paragraph), { type: 'text', author: '', date: '' });

  const props = kids(paragraph).find((n) => tagOf(n) === 'w:pPr');
  const style = props ? kids(props).find((n) => tagOf(n) === 'w:pStyle') : undefined;
  const isHeading = style ? attr(style, 'w:val').startsWith('Heading') : false;
  return {
    pieces,
    bookmarks,
    commentAnchors: anchors,
    isTextTitle: isHeading && bookmarks.some((b) => textIdFromBookmark(b) !== null),
    isSectionHeading: isHeading && !bookmarks.some((b) => textIdFromBookmark(b) !== null),
    original: pieces.filter((p) => p.type !== 'ins').map((p) => p.text).join(''),
  };
}

function collectParagraphs(nodes: Node[], out: Node[] = []): Node[] {
  for (const node of nodes) {
    const tag = tagOf(node);
    if (tag === 'w:p') {
      out.push(node);
    } else if (tag !== '#text') {
      collectParagraphs(kids(node), out);
    }
  }
  return out;
}

/** Turns the pieces of a paragraph into changes; a deletion next to an insertion by one author is a replacement. */
function changesOf(
  pieces: readonly Piece[],
): { kind: ImportedChange['kind']; author: string; date: string; before: string; after: string; offset: number }[] {
  const result: { kind: ImportedChange['kind']; author: string; date: string; before: string; after: string; offset: number }[] = [];
  let i = 0;
  let offset = 0;
  while (i < pieces.length) {
    const piece = pieces[i];
    if (piece.type === 'text') {
      offset += piece.text.length;
      i += 1;
      continue;
    }
    const start = offset;
    let before = '';
    let after = '';
    const { author, date } = piece;
    while (i < pieces.length && pieces[i].type !== 'text' && pieces[i].author === author) {
      if (pieces[i].type === 'del') {
        before += pieces[i].text;
        offset += pieces[i].text.length;
      } else {
        after += pieces[i].text;
      }
      i += 1;
    }
    result.push({ kind: before && after ? 'replacement' : before ? 'deletion' : 'insertion', author, date, before, after, offset: start });
  }
  return result;
}

function words(text: string): Set<string> {
  return new Set(text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean));
}

function similarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) {
    return 0;
  }
  let shared = 0;
  for (const w of a) {
    if (b.has(w)) shared += 1;
  }
  return shared / (a.size + b.size - shared);
}

class Locator {
  private readonly exact = new Map<string, string>();
  private readonly entries: { textId: string; set: Set<string> }[] = [];

  constructor(snapshot: ExportSnapshot | null) {
    if (!snapshot) {
      return;
    }
    for (const [textId, text] of Object.entries(snapshot.texts)) {
      for (const paragraph of text.paragraphs) {
        if (paragraph) {
          this.exact.set(paragraph, textId);
          this.entries.push({ textId, set: words(paragraph) });
        }
      }
    }
  }

  find(original: string): string | null {
    const hit = this.exact.get(original);
    if (hit) {
      return hit;
    }
    const target = words(original);
    let best: { textId: string; score: number } | null = null;
    for (const entry of this.entries) {
      const score = similarity(target, entry.set);
      if (score >= 0.6 && (!best || score > best.score)) {
        best = { textId: entry.textId, score };
      }
    }
    return best ? best.textId : null;
  }
}

async function readExportId(zip: JSZip): Promise<string | null> {
  const file = zip.file('docProps/custom.xml');
  if (!file) {
    return null;
  }
  const xml = await file.async('string');
  const match = new RegExp(`name="${EXPORT_ID_PROPERTY}"[^>]*><vt:lpwstr>([^<]*)</vt:lpwstr>`).exec(xml);
  return match ? match[1] : null;
}

interface RawComment {
  readonly id: string;
  readonly author: string;
  readonly date: string;
  readonly text: string;
  readonly paraId: string;
}

async function readComments(zip: JSZip): Promise<{ comments: RawComment[]; parent: Map<string, string>; done: Set<string> }> {
  const comments: RawComment[] = [];
  const parent = new Map<string, string>();
  const done = new Set<string>();
  const file = zip.file('word/comments.xml');
  if (!file) {
    return { comments, parent, done };
  }
  const root = parser.parse(await file.async('string')) as Node[];
  const container = root.find((n) => tagOf(n) === 'w:comments');
  for (const node of container ? kids(container) : []) {
    if (tagOf(node) !== 'w:comment') {
      continue;
    }
    const paragraphs = collectParagraphs(kids(node));
    const lastPara = paragraphs[paragraphs.length - 1];
    comments.push({
      id: attr(node, 'w:id'),
      author: attr(node, 'w:author'),
      date: attr(node, 'w:date'),
      text: paragraphs.map((p) => textOf(collectRuns(p))).join('\n'),
      paraId: lastPara ? attr(lastPara, 'w14:paraId') : '',
    });
  }
  const extended = zip.file('word/commentsExtended.xml');
  if (extended) {
    const ex = parser.parse(await extended.async('string')) as Node[];
    const holder = ex.find((n) => tagOf(n) === 'w15:commentsEx');
    for (const node of holder ? kids(holder) : []) {
      if (tagOf(node) !== 'w15:commentEx') {
        continue;
      }
      const paraId = attr(node, 'w15:paraId');
      const parentPara = attr(node, 'w15:paraIdParent');
      if (parentPara) parent.set(paraId, parentPara);
      if (attr(node, 'w15:done') === '1') done.add(paraId);
    }
  }
  return { comments, parent, done };
}

function collectRuns(paragraph: Node): Node[] {
  const out: Node[] = [];
  const walk = (nodes: Node[]): void => {
    for (const n of nodes) {
      const tag = tagOf(n);
      if (tag === 'w:r') out.push(...kids(n));
      else if (tag !== 'w:pPr' && tag !== '#text') walk(kids(n));
    }
  };
  walk(kids(paragraph));
  return out;
}

/** The export identifier stored in the document (T23), or null when it has none (or is not a .docx). */
export async function readDocxExportId(buffer: Uint8Array): Promise<string | null> {
  try {
    return await readExportId(await JSZip.loadAsync(buffer));
  } catch {
    return null;
  }
}

export async function importDocx(buffer: Uint8Array, snapshot: ExportSnapshot | null = null): Promise<ImportResult> {
  const zip = await JSZip.loadAsync(buffer);
  const exportId = await readExportId(zip);
  const usable = snapshot && (exportId === null || snapshot.exportId === exportId) ? snapshot : null;
  const locator = new Locator(usable);

  const documentXml = await zip.file('word/document.xml')!.async('string');
  const root = parser.parse(documentXml) as Node[];
  const document = root.find((n) => tagOf(n) === 'w:document')!;
  const body = kids(document).find((n) => tagOf(n) === 'w:body')!;
  const paragraphs = collectParagraphs(kids(body)).map(parseParagraph);
  const raw = await readComments(zip);

  const changes: ImportedChange[] = [];
  const commentAnchor = new Map<string, { text: string; textId: string | null; how: ImportedComment['how'] }>();
  const docTexts = new Map<string, string[]>();
  let current: string | null = null;

  for (const p of paragraphs) {
    if (p.isTextTitle) {
      const name = p.bookmarks.find((b) => textIdFromBookmark(b) !== null)!;
      current = textIdFromBookmark(name);
      docTexts.set(current!, []);
      continue;
    }
    if (p.isSectionHeading) {
      current = null;
      continue;
    }
    const carriesFeedback = p.pieces.some((x) => x.type !== 'text') || p.commentAnchors.size > 0;
    let textId = current;
    let how: ImportedChange['how'] = current ? 'bookmark' : 'none';
    if (!textId && carriesFeedback) {
      textId = locator.find(p.original);
      how = textId ? 'text-match' : 'none';
    }
    if (current) {
      docTexts.get(current)!.push(p.original);
    }
    for (const c of changesOf(p.pieces)) {
      changes.push({ ...c, textId, how, paragraph: p.original });
    }
    for (const [id, text] of p.commentAnchors) {
      commentAnchor.set(id, { text, textId, how });
    }
  }

  const byPara = new Map(raw.comments.map((c) => [c.paraId, c.id]));
  const comments: ImportedComment[] = raw.comments.map((c) => {
    const anchor = commentAnchor.get(c.id);
    const parentPara = raw.parent.get(c.paraId);
    return {
      id: c.id,
      author: c.author,
      date: c.date,
      text: c.text,
      anchor: anchor?.text ?? '',
      parentId: parentPara ? byPara.get(parentPara) : undefined,
      resolved: raw.done.has(c.paraId),
      textId: anchor?.textId ?? null,
      how: anchor?.how ?? 'none',
    };
  });

  const untracked: UntrackedChange[] = [];
  if (usable) {
    for (const [textId, docParagraphs] of docTexts) {
      const exported = usable.texts[textId];
      if (!exported) {
        continue;
      }
      const a = exported.paragraphs.join('\n');
      const b = docParagraphs.join('\n');
      if (a === b) {
        continue;
      }
      let pendingBefore = '';
      let pendingAfter = '';
      /** Exported text consumed before the pending group. */
      let consumed = '';
      const flush = (): void => {
        const before = pendingBefore.trim();
        const after = pendingAfter.trim();
        if (before || after) {
          const lead = /^\s*/.exec(pendingBefore)![0];
          const anchor = before ? consumed + lead : consumed.replace(/\s+$/, '');
          untracked.push({ textId, before, after, prefix: anchor.slice(-40) });
        }
        consumed += pendingBefore;
        pendingBefore = '';
        pendingAfter = '';
      };
      for (const part of diffWords(a, b)) {
        if (part.removed) pendingBefore += part.value;
        else if (part.added) pendingAfter += part.value;
        else {
          flush();
          consumed += part.value;
        }
      }
      flush();
    }
  }

  const counts = new Map<string, { changes: number; comments: number }>();
  for (const c of changes) {
    const entry = counts.get(c.author) ?? { changes: 0, comments: 0 };
    entry.changes += 1;
    counts.set(c.author, entry);
  }
  for (const c of comments) {
    const entry = counts.get(c.author) ?? { changes: 0, comments: 0 };
    entry.comments += 1;
    counts.set(c.author, entry);
  }

  return {
    exportId,
    authors: [...counts].map(([name, v]) => ({ name, ...v })),
    changes,
    comments,
    untracked,
    unattached: { changes: changes.filter((c) => !c.textId).length, comments: comments.filter((c) => !c.textId).length },
  };
}
