import type { Placement, PlanViewNode } from '@wyon/core';

/** A node with where it sits: its section (null for the root) and its position among its siblings. */
export interface Located {
  readonly node: PlanViewNode;
  readonly parentId: string | null;
  readonly index: number;
  readonly depth: number;
}

/** Every node of the plan, depth first: the narrative order (T18). */
export function flattenTree(items: readonly PlanViewNode[], parentId: string | null = null, depth = 0): Located[] {
  return items.flatMap((node, index) => [
    { node, parentId, index, depth },
    ...(node.kind === 'section' ? flattenTree(node.children, node.id, depth + 1) : []),
  ]);
}

export function locateNode(items: readonly PlanViewNode[], id: string): Located | null {
  return flattenTree(items).find((l) => l.node.id === id) ?? null;
}

/** Ids of the texts in narrative order, each once, texts missing from disk left out. */
export function narrativeTextIds(items: readonly PlanViewNode[]): string[] {
  const seen = new Set<string>();
  const ids: string[] = [];
  for (const { node } of flattenTree(items)) {
    if (node.kind === 'text' && node.missing !== true && !seen.has(node.id)) {
      seen.add(node.id);
      ids.push(node.id);
    }
  }
  return ids;
}

/** Section path of each text (titles from the root), for the narrative strip. */
export function sectionPaths(items: readonly PlanViewNode[]): Map<string, string[]> {
  const paths = new Map<string, string[]>();
  const walk = (nodes: readonly PlanViewNode[], path: string[]): void => {
    for (const node of nodes) {
      if (node.kind === 'section') walk(node.children, [...path, node.title]);
      else paths.set(node.id, path);
    }
  };
  walk(items, []);
  return paths;
}

function descendantIds(node: PlanViewNode): Set<string> {
  return new Set(node.kind === 'section' ? flattenTree(node.children).map((l) => l.node.id) : []);
}

/** A node cannot go into itself or into one of its own sections. */
export function canMoveInto(items: readonly PlanViewNode[], id: string, targetSectionId: string | null): boolean {
  if (targetSectionId === null) return true;
  if (id === targetSectionId) return false;
  const moving = locateNode(items, id);
  return moving !== null && !descendantIds(moving.node).has(targetSectionId);
}

export type DropEdge = 'before' | 'after' | 'inside';

/**
 * Placement for dropping `id` on `targetId`: before it, after it, or inside it (at the end, when it is a section).
 * The index is the one the plan will have once `id` has been taken out of its old place, which is what
 * `movePlanNode` expects. Null when the drop is not allowed.
 */
export function dropPlacement(items: readonly PlanViewNode[], id: string, targetId: string, edge: DropEdge): Placement | null {
  const target = locateNode(items, targetId);
  const moving = locateNode(items, id);
  if (!target || !moving || id === targetId) return null;
  if (edge === 'inside') {
    if (target.node.kind !== 'section' || !canMoveInto(items, id, target.node.id)) return null;
    const count = target.node.children.filter((c) => c.id !== id).length;
    return { parentId: target.node.id, index: count };
  }
  if (!canMoveInto(items, id, target.parentId)) return null;
  const siblings = target.parentId === null ? items : (locateNode(items, target.parentId)!.node as Extract<PlanViewNode, { kind: 'section' }>).children;
  const others = siblings.filter((s) => s.id !== id);
  const at = others.findIndex((s) => s.id === targetId);
  return { parentId: target.parentId, index: edge === 'before' ? at : at + 1 };
}

export type MoveStep = 'up' | 'down' | 'indent' | 'outdent';

/**
 * Placement for the keyboard moves of a node (the keyboard twin of drag and drop, D64): one place up or down among its
 * siblings, into the section just above (indent, at its end), or out to just after its section (outdent).
 * Null when the move is not possible.
 */
export function stepPlacement(items: readonly PlanViewNode[], id: string, step: MoveStep): Placement | null {
  const at = locateNode(items, id);
  if (!at) return null;
  const siblings = at.parentId === null ? items : (locateNode(items, at.parentId)!.node as Extract<PlanViewNode, { kind: 'section' }>).children;
  switch (step) {
    case 'up':
      return at.index > 0 ? { parentId: at.parentId, index: at.index - 1 } : null;
    case 'down':
      return at.index < siblings.length - 1 ? { parentId: at.parentId, index: at.index + 1 } : null;
    case 'indent': {
      const above = siblings[at.index - 1];
      return above?.kind === 'section' ? { parentId: above.id, index: above.children.length } : null;
    }
    case 'outdent': {
      if (at.parentId === null) return null;
      const parent = locateNode(items, at.parentId)!;
      return { parentId: parent.parentId, index: parent.index + 1 };
    }
  }
}

/** Where to create a text next to `id`: in the same section, right after it. Root end when `id` is unknown. */
export function placementAfter(items: readonly PlanViewNode[], id: string | null): Placement {
  const at = id === null ? null : locateNode(items, id);
  return at ? { parentId: at.parentId, index: at.index + 1 } : { parentId: null };
}
