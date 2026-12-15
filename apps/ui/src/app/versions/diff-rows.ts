import type { Hunk } from '@wyon/core';

/** Unchanged prose between two blocks, shortened in the middle when it is long. */
export interface ContextRow {
  readonly kind: 'context';
  readonly text: string;
  /** True when the middle was cut. */
  readonly shortened: boolean;
}

/** One block of difference. `index` is the position `restoreTextHunks` takes. */
export interface HunkRow {
  readonly kind: 'hunk';
  readonly index: number;
  /** What the current text has there ("" for a block that exists only in the old version). */
  readonly current: string;
  /** What the old version has there ("" for a block that was added since). */
  readonly previous: string;
  readonly addedWords: number;
  readonly removedWords: number;
}

export type DiffRow = ContextRow | HunkRow;

export const CONTEXT_EDGE = 80;

function context(text: string, hasBefore: boolean, hasAfter: boolean): ContextRow | null {
  if (text === '') {
    return null;
  }
  // only the edges that touch a block matter; without any block the whole text is shown
  const head = hasBefore ? CONTEXT_EDGE : 0;
  const tail = hasAfter ? CONTEXT_EDGE : 0;
  if ((!hasBefore && !hasAfter) || text.length <= head + tail + 20) {
    return { kind: 'context', text, shortened: false };
  }
  return { kind: 'context', text: `${text.slice(0, head)}\u2026${tail === 0 ? '' : text.slice(text.length - tail)}`, shortened: true };
}

/**
 * Lays the comparison out for display: the unchanged prose around each block of difference, kept short, and the
 * blocks themselves. The same rows feed the side-by-side and the inline view (D80).
 */
export function buildDiffRows(current: string, hunks: readonly Hunk[]): DiffRow[] {
  const rows: DiffRow[] = [];
  let cursor = 0;
  hunks.forEach((hunk, index) => {
    const before = context(current.slice(cursor, hunk.start), index > 0, true);
    if (before) {
      rows.push(before);
    }
    rows.push({ kind: 'hunk', index, current: hunk.newText, previous: hunk.oldText, addedWords: hunk.addedWords, removedWords: hunk.removedWords });
    cursor = hunk.end;
  });
  const tail = context(current.slice(cursor), hunks.length > 0, false);
  if (tail) {
    rows.push(tail);
  }
  return rows;
}

/** Version ids are file stamps; shown as the date they were saved. */
export function formatSavedAt(iso: string, locale?: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : date.toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' });
}
