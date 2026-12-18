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
