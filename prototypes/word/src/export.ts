import {
  AlignmentType,
  Bookmark,
  CommentRangeEnd,
  CommentRangeStart,
  CommentReference,
  Document,
  FootnoteReferenceRun,
  HeadingLevel,
  Packer,
  Paragraph,
  TextRun,
  type ICommentOptions,
  type ParagraphChild,
} from 'docx';
import { EXPORT_ID_PROPERTY, bookmarkName } from './bookmarks';
import {
  DEFAULT_PROFILE,
  flattenTexts,
  paragraphText,
  type ExportProfile,
  type PreviousComment,
  type SectionNode,
  type TextNode,
} from './model';

export interface ExportSnapshot {
  readonly exportId: string;
  readonly createdAt: string;
  /** Exact text of each exported text, paragraph by paragraph, footnotes as `[^]`. */
  readonly texts: Readonly<Record<string, { readonly title: string; readonly paragraphs: readonly string[] }>>;
}

export interface ExportOptions {
  readonly exportId: string;
  readonly profile?: ExportProfile;
  readonly previousComments?: readonly PreviousComment[];
  readonly now?: Date;
}

const LEVELS = [
  HeadingLevel.HEADING_1,
  HeadingLevel.HEADING_2,
  HeadingLevel.HEADING_3,
  HeadingLevel.HEADING_4,
  HeadingLevel.HEADING_5,
  HeadingLevel.HEADING_6,
];

export async function exportDocx(
  root: readonly (SectionNode | TextNode)[],
  options: ExportOptions,
): Promise<{ buffer: Buffer; snapshot: ExportSnapshot }> {
  const profile = options.profile ?? DEFAULT_PROFILE;
  const previous = options.previousComments ?? [];
  const footnotes: Record<number, { children: Paragraph[] }> = {};
  let footnoteCounter = 0;
  const children: Paragraph[] = [];
  const snapshotTexts: Record<string, { title: string; paragraphs: string[] }> = {};
  const usedComments = new Set<number>();

  const run = (text: string): TextRun => new TextRun({ text, font: profile.font, size: profile.size });

  function bodyParagraph(text: TextNode, index: number): Paragraph {
    const parts: ParagraphChild[] = [];
    for (const segment of text.paragraphs[index]) {
      if (typeof segment !== 'string') {
        footnoteCounter += 1;
        footnotes[footnoteCounter] = { children: [new Paragraph({ children: [run(segment.note)] })] };
        parts.push(new FootnoteReferenceRun(footnoteCounter));
        continue;
      }
      let remaining = segment;
      for (const comment of previous.filter((c) => c.textId === text.id && !usedComments.has(c.id) && !c.parentId)) {
        const at = remaining.indexOf(comment.quote);
        if (at < 0) {
          continue;
        }
        usedComments.add(comment.id);
        const replies = previous.filter((c) => c.parentId === comment.id);
        const ids = [comment, ...replies].map((c) => c.id);
        if (at > 0) {
          parts.push(run(remaining.slice(0, at)));
        }
        parts.push(...ids.map((id) => new CommentRangeStart(id)));
        parts.push(run(comment.quote));
        parts.push(...ids.map((id) => new CommentRangeEnd(id)));
        parts.push(...ids.map((id) => new TextRun({ children: [new CommentReference(id)] })));
        remaining = remaining.slice(at + comment.quote.length);
      }
      if (remaining) {
        parts.push(run(remaining));
      }
    }
    return new Paragraph({
      children: parts,
      alignment: AlignmentType.LEFT,
      indent: { firstLine: profile.firstLineIndentTwips },
      spacing: { line: profile.lineTwips },
    });
  }

  function walk(nodes: readonly (SectionNode | TextNode)[], depth: number): void {
    for (const node of nodes) {
      const heading = LEVELS[Math.min(depth, LEVELS.length - 1)];
      if (node.kind === 'section') {
        children.push(new Paragraph({ heading, children: [new TextRun(node.title)] }));
        walk(node.children, depth + 1);
        continue;
      }
      children.push(
        new Paragraph({
          heading,
          children: [new Bookmark({ id: bookmarkName(node.id), children: [new TextRun(node.title)] })],
        }),
      );
      snapshotTexts[node.id] = { title: node.title, paragraphs: node.paragraphs.map(paragraphText) };
      node.paragraphs.forEach((_, i) => children.push(bodyParagraph(node, i)));
    }
  }
  walk(root, 0);

  const author = (c: PreviousComment): string => c.author;
  const comments: ICommentOptions[] = previous
    .filter((c) => usedComments.has(c.id) || (c.parentId !== undefined && usedComments.has(c.parentId)))
    .map((c) => ({
      id: c.id,
      author: author(c),
      date: c.date ? new Date(c.date) : options.now ?? new Date(),
      parentId: c.parentId,
      resolved: c.resolved,
      children: [new Paragraph({ children: [new TextRun(c.text)] })],
    }));

  const document = new Document({
    creator: 'WYON',
    customProperties: [{ name: EXPORT_ID_PROPERTY, value: options.exportId }],
    footnotes,
    ...(comments.length > 0 ? { comments: { children: comments } } : {}),
    sections: [{ children }],
  });
  const buffer = await Packer.toBuffer(document);
  void flattenTexts;
  return {
    buffer,
    snapshot: { exportId: options.exportId, createdAt: (options.now ?? new Date()).toISOString(), texts: snapshotTexts },
  };
}
