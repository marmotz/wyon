import { FieldReader, withExtra, type ReadIssue } from './entity';
import { readFrontMatter, writeFrontMatter } from './front-matter';

export const INBOX_DIR = 'inbox';
export const TRASH_DIR = 'inbox/.trash';

/** A quick-capture note, before any classification. Once classified it no longer exists (D17). */
export interface Note {
  readonly id: string;
  /** ISO date-time of the capture. */
  readonly created: string;
  /** ISO date-time of the move to the trash, for a note in the trash. */
  readonly deleted?: string;
  readonly body: string;
  readonly extra: Readonly<Record<string, unknown>>;
  readonly readIssues: readonly ReadIssue[];
}

/** Line shown as the title of a note: its first non-empty line, without Markdown heading marks. */
export function noteTitle(body: string): string {
  for (const line of body.split(/\r?\n/)) {
    const cleaned = line.replace(/^\s*#+\s*/, '').trim();
    if (cleaned !== '') {
      return cleaned;
    }
  }
  return '';
}

/** Start of the text, without its title line, on one line, for lists. */
export function noteExcerpt(body: string, length = 140): string {
  const lines = body.split(/\r?\n/);
  const first = lines.findIndex((l) => l.trim() !== '');
  const rest = first === -1 ? '' : lines.slice(first + 1).join(' ').replace(/\s+/g, ' ').trim();
  return rest.length > length ? `${rest.slice(0, length - 1).trimEnd()}…` : rest;
}

/** Reads a note file. Null when it has no id (entirely unreadable). */
export function parseNote(source: string): { note: Note } | { error: string } {
  const front = readFrontMatter(source);
  if (!front) {
    return { error: 'no readable front matter' };
  }
  const reader = new FieldReader(front.data);
  const id = reader.string('id');
  if (id === undefined || id === '') {
    return { error: 'no id' };
  }
  const created = reader.scalar('created') ?? '';
  const deleted = reader.scalar('deleted');
  return { note: { id, created, ...(deleted === undefined ? {} : { deleted }), body: front.body, extra: reader.rest, readIssues: reader.issues } };
}

export function serializeNote(note: Note): string {
  return writeFrontMatter(withExtra({ id: note.id, created: note.created === '' ? undefined : note.created, deleted: note.deleted }, note.extra), note.body);
}
