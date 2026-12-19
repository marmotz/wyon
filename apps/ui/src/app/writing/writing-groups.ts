import type { ProgressNode, ProgressView } from '@wyon/core';

export type TextNode = Extract<ProgressNode, { kind: 'text' }>;

export interface TextGroup {
  readonly id: string;
  /** Titles of the sections above the texts, outermost first; empty at the root. */
  readonly path: readonly string[];
  /** True for the texts that are outside the plan. */
  readonly unplaced: boolean;
  readonly texts: readonly TextNode[];
}

/** The texts of the plan in narrative order, grouped by the section that holds them; the unplaced ones last. */
export function textGroups(view: Pick<ProgressView, 'items' | 'unplaced'>): readonly TextGroup[] {
  const groups: { id: string; path: readonly string[]; unplaced: boolean; texts: TextNode[] }[] = [];
  const walk = (nodes: readonly ProgressNode[], id: string, path: readonly string[]): void => {
    let open: TextNode[] | null = null;
    for (const node of nodes) {
      if (node.kind === 'section') {
        open = null;
        walk(node.children, node.id, [...path, node.title]);
        continue;
      }
      if (!open) {
        open = [];
        groups.push({ id: `${id}:${node.id}`, path, unplaced: false, texts: open });
      }
      open.push(node);
    }
  };
  walk(view.items, 'root', []);
  if (view.unplaced.length > 0) groups.push({ id: 'unplaced', path: [], unplaced: true, texts: [...view.unplaced] });
  return groups;
}
