import { FieldReader, listData, withExtra, type ReadIssue } from './entity';
import { readFrontMatter, writeFrontMatter } from './front-matter';

/** A text of the work (the content, a leaf of the plan). It may exist outside the plan. */
export interface WyonText {
  readonly id: string;
  readonly title: string;
  /** Free label ("scene", "chapter", "poem"): changes no behaviour (D68). */
  readonly label?: string;
  readonly status?: string;
  readonly summary?: string;
  /** What the text brings to the story. */
  readonly objective?: string;
  /** What opposes: the stakes. */
  readonly stakes?: string;
  /** Sheet id of the place. */
  readonly location?: string;
  /** Sheet ids of the characters present. */
  readonly characters: readonly string[];
  readonly tags: readonly string[];
  /** Chronological position (T17): optional date and relations, each written in both entities (T16). */
  readonly date?: string;
  readonly after: readonly string[];
  readonly before: readonly string[];
  readonly sameTime: readonly string[];
  /** The prose, Markdown. */
  readonly body: string;
  readonly extra: Readonly<Record<string, unknown>>;
  readonly readIssues: readonly ReadIssue[];
}

export type TextParse = { readonly text: WyonText } | { readonly error: string };

export function parseText(source: string): TextParse {
  const front = readFrontMatter(source);
  if (!front) {
    return { error: 'no readable front matter' };
  }
  const reader = new FieldReader(front.data);
  const id = reader.string('id');
  if (id === undefined || id === '') {
    return { error: 'no id' };
  }
  const title = reader.string('title') ?? '';
  const label = reader.string('label');
  const status = reader.string('status');
  const summary = reader.string('summary');
  const objective = reader.string('objective');
  const stakes = reader.string('stakes');
  const location = reader.string('location');
  const characters = reader.stringList('characters');
  const tags = reader.stringList('tags');
  const date = reader.scalar('date');
  const after = reader.stringList('after');
  const before = reader.stringList('before');
  const sameTime = reader.stringList('same-time');
  const defined = <K extends string, V>(key: K, value: V | undefined): { [P in K]?: V } => (value === undefined ? {} : ({ [key]: value } as { [P in K]?: V }));
  return {
    text: {
      id,
      title,
      ...defined('label', label),
      ...defined('status', status),
      ...defined('summary', summary),
      ...defined('objective', objective),
      ...defined('stakes', stakes),
      ...defined('location', location),
      characters,
      tags,
      ...defined('date', date),
      after,
      before,
      sameTime,
      body: front.body,
      extra: reader.rest,
      readIssues: reader.issues,
    },
  };
}

export function serializeText(text: WyonText): string {
  const data: Record<string, unknown> = {
    id: text.id,
    title: text.title === '' ? undefined : text.title,
    label: text.label,
    status: text.status,
    summary: text.summary,
    objective: text.objective,
    stakes: text.stakes,
    location: text.location,
    characters: listData(text.characters),
    tags: listData(text.tags),
    date: text.date,
    after: listData(text.after),
    before: listData(text.before),
    'same-time': listData(text.sameTime),
  };
  return writeFrontMatter(withExtra(data, text.extra), text.body);
}
