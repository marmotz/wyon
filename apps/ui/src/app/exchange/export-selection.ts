import type { PlanViewNode } from '@wyon/core';

/** Ids of the texts below a node (the node itself for a text). */
export function textIdsOf(node: PlanViewNode): string[] {
  return node.kind === 'text' ? [node.id] : node.children.flatMap(textIdsOf);
}

export function allTextIds(items: readonly PlanViewNode[]): string[] {
  return items.flatMap(textIdsOf);
}

/** Every section id of a plan, depth first. */
export function allSectionIds(items: readonly PlanViewNode[]): string[] {
  return items.flatMap((n) => (n.kind === 'section' ? [n.id, ...allSectionIds(n.children)] : []));
}

/** Checks or unchecks a node and everything below it. The selection is the set of checked TEXT ids. */
export function setChecked(selection: ReadonlySet<string>, node: PlanViewNode, on: boolean): Set<string> {
  const next = new Set(selection);
  for (const id of textIdsOf(node)) {
    if (on) {
      next.add(id);
    } else {
      next.delete(id);
    }
  }
  return next;
}

export type CheckState = 'all' | 'some' | 'none';

/** State of a node: a section is `some` when only part of its texts are checked. A section without text is `none`. */
export function checkState(selection: ReadonlySet<string>, node: PlanViewNode): CheckState {
  const ids = textIdsOf(node);
  const count = ids.filter((id) => selection.has(id)).length;
  if (count === 0) {
    return 'none';
  }
  return count === ids.length ? 'all' : 'some';
}

/**
 * The ids to send in an export request: the topmost sections that are fully checked (a section brings everything
 * in it) and the checked texts outside them. Undefined when every text is checked (the whole work), and an empty
 * list when nothing is checked.
 */
export function selectionIds(items: readonly PlanViewNode[], selection: ReadonlySet<string>): string[] | undefined {
  const every = allTextIds(items);
  if (every.length > 0 && every.every((id) => selection.has(id))) {
    return undefined;
  }
  const walk = (nodes: readonly PlanViewNode[]): string[] =>
    nodes.flatMap((node) => {
      if (node.kind === 'text') {
        return selection.has(node.id) ? [node.id] : [];
      }
      const state = checkState(selection, node);
      return state === 'all' ? [node.id] : state === 'some' ? walk(node.children) : [];
    });
  return walk(items);
}
