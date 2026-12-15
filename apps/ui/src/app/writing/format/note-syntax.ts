import { isFootnote, type NoteDefinition } from '@wyon/core';

/** The three sorts of note (annotations.md). A review note comes from a reviewer (flag `review`). */
export type NoteKind = 'footnote' | 'author' | 'review';

export const NOTE_KINDS: readonly NoteKind[] = ['footnote', 'author', 'review'];

/** A note definition stored after the prose (T15): `[^id]: {flags} text`. */
export type Note = NoteDefinition;

export interface SplitProse {
  /** Markdown of the prose, without the trailing note definitions and without the final newline. */
  readonly prose: string;
  readonly notes: readonly Note[];
}

const DEFINITION = /^\[\^([\w-]+)\]:[ \t]*(?:\{([^}\n]*)\}[ \t]*)?(.*)$/;
const REFERENCE = /\[\^([\w-]+)\](?!:)/g;

/**
 * Splits the body of a text into prose and the note definitions that close it. Only the trailing block of
 * definitions is taken: a definition-looking line in the middle stays prose. Never throws.
 */
export function splitProse(body: string): SplitProse {
  const lines = body.replace(/\r\n?/g, '\n').split('\n');
  const notes: Note[] = [];
  let end = lines.length;
  while (end > 0) {
    const line = lines[end - 1]!;
    if (line.trim() === '') {
      end--;
      continue;
    }
    const match = DEFINITION.exec(line);
    if (!match) break;
    notes.unshift({ id: match[1]!, flags: (match[2] ?? '').split(/[\s,]+/).filter(Boolean), text: match[3] ?? '' });
    end--;
  }
  return { prose: lines.slice(0, end).join('\n').replace(/\n+$/, ''), notes };
}

/** Reference ids in order of first appearance in a Markdown prose. */
export function referenceOrder(prose: string): string[] {
  const seen: string[] = [];
  for (const m of prose.matchAll(REFERENCE)) {
    if (!seen.includes(m[1]!)) seen.push(m[1]!);
  }
  return seen;
}

export function renderNote(note: Note): string {
  const flags = note.flags.length > 0 ? `{${note.flags.join(' ')}} ` : '';
  return `[^${note.id}]: ${flags}${note.text}`;
}

/**
 * Rebuilds a body. Definitions follow the order of first reference (T40); a definition nobody refers to is
 * kept at the end, so nothing is lost (tolerant reading, D23). The body ends with one newline.
 */
export function joinProse(prose: string, notes: readonly Note[]): string {
  const byId = new Map(notes.map((n) => [n.id, n]));
  const ordered: Note[] = [];
  for (const id of referenceOrder(prose)) {
    const note = byId.get(id);
    if (note) {
      ordered.push(note);
      byId.delete(id);
    }
  }
  ordered.push(...byId.values());
  const definitions = ordered.map(renderNote).join('\n');
  const parts = [prose, definitions].filter((p) => p !== '');
  return parts.length === 0 ? '' : `${parts.join('\n\n')}\n`;
}

export function noteKind(note: Pick<Note, 'flags'>): NoteKind {
  if (note.flags.includes('review')) return 'review';
  return isFootnote({ id: '', flags: note.flags, text: '' }) ? 'footnote' : 'author';
}

export const isDone = (note: Pick<Note, 'flags'>): boolean => note.flags.includes('done');

/** Flags with the processed state set (`done` replaces `todo`) or cleared. Other flags are kept. */
export function withDone(flags: readonly string[], done: boolean): string[] {
  const rest = flags.filter((f) => f !== 'done' && f !== 'todo');
  return done ? [...rest, 'done'] : [...rest, ...(flags.includes('todo') || flags.includes('done') ? ['todo'] : [])];
}

/** Flags turned into the given kind (the kind flag comes first). Other flags are kept. */
export function withKind(flags: readonly string[], kind: NoteKind): string[] {
  const rest = flags.filter((f) => f !== 'author' && f !== 'review');
  return kind === 'footnote' ? rest : [kind, ...rest];
}

/** A free identifier for a new note: `n1`, `n2`... */
export function nextNoteId(taken: Iterable<string>): string {
  const used = new Set(taken);
  let n = 1;
  while (used.has(`n${n}`)) n++;
  return `n${n}`;
}
