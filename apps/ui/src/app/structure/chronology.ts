/**
 * Pure helpers for the chronological strip (T17, T19). The columns come from the core (`layoutTimeline`): entries of a
 * column are simultaneous or unordered between themselves, columns are in time order.
 */

export interface ChronologyMove {
  /** Entry the moved one goes right after (null: nothing before it). */
  readonly previous: string | null;
  /** Entry the moved one goes right before (null: nothing after it). */
  readonly next: string | null;
}

/** Column of an entry, or -1. */
export function columnOf(columns: readonly (readonly string[])[], id: string): number {
  return columns.findIndex((c) => c.includes(id));
}

/**
 * Where to drop an entry to move it one column earlier (`-1`) or later (`1`): between the column it jumps over and the
 * one beyond. Null at the ends, or when the entry is not on the strip.
 */
export function chronologyStep(columns: readonly (readonly string[])[], id: string, direction: -1 | 1): ChronologyMove | null {
  const at = columnOf(columns, id);
  if (at < 0) return null;
  const last = (c: readonly string[] | undefined): string | null => (c && c.length > 0 ? (c[c.length - 1] ?? null) : null);
  const first = (c: readonly string[] | undefined): string | null => (c && c.length > 0 ? (c[0] ?? null) : null);
  if (direction === -1) {
    if (at === 0) return null;
    return { previous: last(columns[at - 2]), next: first(columns[at - 1]) };
  }
  if (at >= columns.length - 1) return null;
  return { previous: last(columns[at + 1]), next: first(columns[at + 2]) };
}

/**
 * The gaps of the strip, each as a drop target: before the first column, between two columns, after the last.
 * A drop in a gap places the entry right after `previous` and right before `next`.
 */
export function chronologyGaps(columns: readonly (readonly string[])[]): ChronologyMove[] {
  const edge = (c: readonly string[] | undefined, end: 'first' | 'last'): string | null => (c && c.length > 0 ? (end === 'first' ? (c[0] ?? null) : (c[c.length - 1] ?? null)) : null);
  const gaps: ChronologyMove[] = [];
  for (let i = 0; i <= columns.length; i++) {
    gaps.push({ previous: edge(columns[i - 1], 'last'), next: edge(columns[i], 'first') });
  }
  return gaps;
}
