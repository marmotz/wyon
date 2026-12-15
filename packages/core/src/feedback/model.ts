import { parse, stringify } from 'yaml';
import type { ImportResult } from '../export/engine';

/** Folder of the feedback rounds: one readable YAML file per imported Word file. */
export const FEEDBACK_DIR = 'retours';

export type FeedbackKind = 'replacement' | 'insertion' | 'deletion' | 'comment' | 'untracked';
export type FeedbackStatus = 'open' | 'accepted' | 'refused' | 'resolved';
/** How the item found its text: the Word bookmark, a text match, or the author (D93). */
export type FeedbackHow = 'bookmark' | 'text-match' | 'manual' | 'none';

export const FEEDBACK_STATUSES: readonly FeedbackStatus[] = ['open', 'accepted', 'refused', 'resolved'];

export interface FeedbackReply {
  readonly author: string;
  readonly date: string;
  readonly text: string;
  /** True for a reply written in WYON by the author. */
  readonly own: boolean;
}

export interface FeedbackItem {
  readonly id: string;
  readonly roundId: string;
  readonly kind: FeedbackKind;
  /** Name found in the Word file. */
  readonly author: string;
  /** Person of the project this author was associated with (D93). */
  readonly person?: string;
  readonly date: string;
  /** Text it belongs to; null while unattached. */
  readonly textId: string | null;
  readonly how: FeedbackHow;
  readonly status: FeedbackStatus;
  /** Passage the proposal replaces (changes) or removes. */
  readonly before?: string;
  /** What the reviewer wants there. */
  readonly after?: string;
  /** Passage a comment is attached to. */
  readonly anchor?: string;
  /** Comment text. */
  readonly text?: string;
  readonly replies: readonly FeedbackReply[];
  /** Context to find the passage again after the text moved on (D34). */
  readonly prefix?: string;
  readonly paragraph?: string;
  readonly joiner?: string;
}

export interface FeedbackRound {
  readonly id: string;
  readonly importedAt: string;
  readonly fileName: string;
  readonly exportId: string | null;
  /** Whether the snapshot of the export was found and used to detect untracked changes. */
  readonly snapshotUsed: boolean;
  readonly authors: readonly { readonly name: string; readonly person?: string }[];
  readonly items: readonly FeedbackItem[];
}

export interface FeedbackRoundSummary {
  readonly id: string;
  readonly importedAt: string;
  readonly fileName: string;
  readonly exportId: string | null;
  readonly snapshotUsed: boolean;
  readonly authors: readonly { readonly name: string; readonly person?: string; readonly changes: number; readonly comments: number }[];
  readonly items: number;
  readonly open: number;
  /** Items that could not be attached to a text: the author places them by hand (D93). */
  readonly unattached: number;
}

export interface FeedbackFilter {
  readonly roundId?: string;
  /** Matches the author name or the person it was associated with. */
  readonly person?: string;
  /** `change` is every proposal on the text, `comment` is a comment. */
  readonly type?: 'change' | 'comment';
  readonly status?: FeedbackStatus;
  readonly textId?: string;
  /** Only items without a text. */
  readonly unattached?: boolean;
}

/** Turns the reader's result into items. Word replies become replies of their comment. */
export function itemsFromImport(roundId: string, result: ImportResult): FeedbackItem[] {
  const items: FeedbackItem[] = [];
  let n = 0;
  const nextId = (): string => `${roundId}-${++n}`;
  const how = (value: string): FeedbackHow => (value === 'bookmark' || value === 'text-match' ? value : 'none');

  for (const c of result.changes) {
    items.push({
      id: nextId(),
      roundId,
      kind: c.kind,
      author: c.author,
      date: c.date,
      textId: c.textId,
      how: how(c.how),
      status: 'open',
      ...(c.before === '' ? {} : { before: c.before }),
      ...(c.after === '' ? {} : { after: c.after }),
      replies: [],
      prefix: c.paragraph.slice(Math.max(0, c.offset - 40), c.offset),
      paragraph: c.paragraph,
    });
  }
  for (const u of result.untracked) {
    items.push({
      id: nextId(),
      roundId,
      kind: 'untracked',
      author: '',
      date: '',
      textId: u.textId,
      how: 'text-match',
      status: 'open',
      ...(u.before === '' ? {} : { before: u.before }),
      ...(u.after === '' ? {} : { after: u.after }),
      replies: [],
      prefix: u.prefix,
      ...(u.before === '' ? { joiner: ' ' } : {}),
    });
  }
  const roots = result.comments.filter((c) => c.parentId === undefined);
  const threads = new Map<string, FeedbackReply[]>();
  const rootOf = (commentId: string): string | undefined => {
    let current = result.comments.find((x) => x.id === commentId);
    for (let guard = 0; current?.parentId !== undefined && guard < 100; guard++) {
      current = result.comments.find((x) => x.id === current!.parentId);
    }
    return current && current.parentId === undefined ? current.id : undefined;
  };
  for (const c of result.comments.filter((x) => x.parentId !== undefined)) {
    const root = rootOf(c.id);
    if (root !== undefined) {
      threads.set(root, [...(threads.get(root) ?? []), { author: c.author, date: c.date, text: c.text, own: false }]);
    }
  }
  for (const c of roots) {
    items.push({
      id: nextId(),
      roundId,
      kind: 'comment',
      author: c.author,
      date: c.date,
      textId: c.textId,
      how: how(c.how),
      status: c.resolved ? 'resolved' : 'open',
      anchor: c.anchor,
      text: c.text,
      replies: threads.get(c.id) ?? [],
    });
  }
  return items;
}

export function serializeRound(round: FeedbackRound): string {
  return stringify(
    {
      id: round.id,
      importedAt: round.importedAt,
      fileName: round.fileName,
      exportId: round.exportId,
      snapshotUsed: round.snapshotUsed,
      authors: round.authors,
      items: round.items,
    },
    { lineWidth: 0 },
  );
}

const STR = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined);

/** Tolerant reading: a damaged item is skipped, an unknown status becomes `open`. Null when the file is not a round. */
export function parseRound(source: string): FeedbackRound | null {
  let data: unknown;
  try {
    data = parse(source);
  } catch {
    return null;
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return null;
  const d = data as Record<string, unknown>;
  const id = STR(d['id']);
  if (!id) return null;
  const authors = (Array.isArray(d['authors']) ? d['authors'] : []).flatMap((a): { name: string; person?: string }[] => {
    const r = a as Record<string, unknown> | null;
    const name = STR(r?.['name']);
    return name === undefined ? [] : [{ name, ...(STR(r?.['person']) ? { person: STR(r?.['person'])! } : {}) }];
  });
  const kinds: readonly string[] = ['replacement', 'insertion', 'deletion', 'comment', 'untracked'];
  const items = (Array.isArray(d['items']) ? d['items'] : []).flatMap((raw): FeedbackItem[] => {
    const r = raw as Record<string, unknown> | null;
    if (typeof r !== 'object' || r === null) return [];
    const itemId = STR(r['id']);
    const kind = STR(r['kind']);
    if (!itemId || !kind || !kinds.includes(kind)) return [];
    const status = STR(r['status']);
    const replies = (Array.isArray(r['replies']) ? r['replies'] : []).flatMap((x): FeedbackReply[] => {
      const q = x as Record<string, unknown> | null;
      const text = STR(q?.['text']);
      return text === undefined ? [] : [{ author: STR(q?.['author']) ?? '', date: STR(q?.['date']) ?? '', text, own: q?.['own'] === true }];
    });
    const opt = <K extends string>(key: K): { [P in K]?: string } => (STR(r[key]) === undefined ? {} : ({ [key]: STR(r[key]) } as { [P in K]?: string }));
    const howValue = STR(r['how']);
    return [
      {
        id: itemId,
        roundId: id,
        kind: kind as FeedbackKind,
        author: STR(r['author']) ?? '',
        date: STR(r['date']) ?? '',
        textId: STR(r['textId']) ?? null,
        how: howValue === 'bookmark' || howValue === 'text-match' || howValue === 'manual' ? howValue : 'none',
        status: FEEDBACK_STATUSES.includes(status as FeedbackStatus) ? (status as FeedbackStatus) : 'open',
        ...opt('person'),
        ...opt('before'),
        ...opt('after'),
        ...opt('anchor'),
        ...opt('text'),
        ...opt('prefix'),
        ...opt('paragraph'),
        ...opt('joiner'),
        replies,
      },
    ];
  });
  return {
    id,
    importedAt: STR(d['importedAt']) ?? '',
    fileName: STR(d['fileName']) ?? '',
    exportId: STR(d['exportId']) ?? null,
    snapshotUsed: d['snapshotUsed'] === true,
    authors,
    items,
  };
}
