import { diff3Merge } from 'node-diff3';

export interface TextConflict {
  readonly kind: 'text';
  /** Index of the first line of the block in the merged text. */
  readonly line: number;
  readonly base: string;
  readonly mine: string;
  readonly theirs: string;
}

export interface TextMerge {
  /** Merged text. Where a conflict remains, "mine" is kept so nothing is damaged; `conflicts` carries the other side. */
  readonly text: string;
  readonly conflicts: readonly TextConflict[];
}

const OPTIONS = { excludeFalseConflicts: true } as const;

/** Words and the spaces between them as separate items, so joining gives the text back exactly. */
const tokens = (text: string): string[] => (text === '' ? [] : text.split(/(\s+)/).filter((t) => t !== ''));

/**
 * Three-way merge of prose written one paragraph per line (T40): lines first, then words inside the lines
 * both authors touched. Never drops text silently: unresolved overlaps are reported, with both sides.
 */
export function mergeText(base: string, mine: string, theirs: string): TextMerge {
  if (mine === theirs) return { text: mine, conflicts: [] };
  if (base === mine) return { text: theirs, conflicts: [] };
  if (base === theirs) return { text: mine, conflicts: [] };

  const out: string[] = [];
  const conflicts: TextConflict[] = [];
  for (const block of diff3Merge(mine.split('\n'), base.split('\n'), theirs.split('\n'), OPTIONS)) {
    if (block.ok) {
      out.push(...block.ok);
      continue;
    }
    const c = block.conflict!;
    const words = diff3Merge(tokens(c.a.join('\n')), tokens(c.o.join('\n')), tokens(c.b.join('\n')), OPTIONS);
    if (words.every((w) => w.ok)) {
      out.push(...words.flatMap((w) => w.ok!).join('').split('\n'));
    } else {
      conflicts.push({ kind: 'text', line: out.length, base: c.o.join('\n'), mine: c.a.join('\n'), theirs: c.b.join('\n') });
      out.push(...c.a);
    }
  }
  return { text: out.join('\n'), conflicts };
}
