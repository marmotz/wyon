/**
 * Narrative arcs and parallel plots (structure.md). An arc has no file of its own: a text belongs to an arc
 * through a tag `arc:<name>`, so the arcs survive any tool that reads the text files, and the author can also
 * write them by hand. Pure functions, never mutate their input.
 */

export const ARC_TAG_PREFIX = 'arc:';

/** Name of the arc a tag stands for, or null for an ordinary tag. */
export function arcOfTag(tag: string): string | null {
  if (!tag.startsWith(ARC_TAG_PREFIX)) return null;
  const name = tag.slice(ARC_TAG_PREFIX.length).trim();
  return name === '' ? null : name;
}

export const arcTag = (name: string): string => `${ARC_TAG_PREFIX}${name.trim()}`;

export interface Arc {
  readonly name: string;
  /** Texts of the arc, in the order they were given. */
  readonly textIds: readonly string[];
}

/** Arcs found in the tags of the texts, by name. `texts` are given in narrative order to keep that order inside each arc. */
export function collectArcs(texts: readonly { readonly id: string; readonly tags: readonly string[] }[]): Arc[] {
  const arcs = new Map<string, string[]>();
  for (const text of texts) {
    for (const tag of text.tags) {
      const name = arcOfTag(tag);
      if (name === null) continue;
      const ids = arcs.get(name) ?? [];
      if (!ids.includes(text.id)) ids.push(text.id);
      arcs.set(name, ids);
    }
  }
  return [...arcs].map(([name, textIds]) => ({ name, textIds })).sort((a, b) => a.name.localeCompare(b.name));
}

export function arcsOf(tags: readonly string[]): string[] {
  return tags.flatMap((t) => arcOfTag(t) ?? []);
}

/** Tags with the text added to the arc (once). */
export function withArc(tags: readonly string[], name: string): string[] {
  const tag = arcTag(name);
  return tags.includes(tag) ? [...tags] : [...tags, tag];
}

export function withoutArc(tags: readonly string[], name: string): string[] {
  const tag = arcTag(name);
  return tags.filter((t) => t !== tag);
}

/** Tags with the arc renamed; the arc keeps its place in the list. A rename onto an existing arc merges them. */
export function renameArcTag(tags: readonly string[], from: string, to: string): string[] {
  const source = arcTag(from);
  const target = arcTag(to);
  const out: string[] = [];
  for (const tag of tags) {
    const next = tag === source ? target : tag;
    if (!out.includes(next)) out.push(next);
  }
  return out;
}

/**
 * Where an arc runs: the first and last positions of its texts in `order` (narrative order), or null when none
 * of its texts is in `order`. The line of the arc crosses everything between the two.
 */
export function arcSpan(order: readonly string[], arc: Arc): { readonly first: number; readonly last: number } | null {
  const positions = arc.textIds.map((id) => order.indexOf(id)).filter((i) => i >= 0);
  return positions.length === 0 ? null : { first: Math.min(...positions), last: Math.max(...positions) };
}
