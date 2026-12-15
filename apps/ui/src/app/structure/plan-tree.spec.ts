import type { PlanViewNode } from '@wyon/core';
import { describe, expect, it } from 'vitest';
import { canMoveInto, dropPlacement, flattenTree, locateNode, narrativeTextIds, placementAfter, sectionPaths, stepPlacement } from './plan-tree';

const text = (id: string, extra: object = {}): PlanViewNode => ({ kind: 'text', id, title: id, ...extra });
const section = (id: string, children: PlanViewNode[]): PlanViewNode => ({ kind: 'section', id, title: id, children });

/**
 * root: s1[ t1, s2[ t2, t3 ], t4 ], t5, s3[]
 */
const plan: PlanViewNode[] = [section('s1', [text('t1'), section('s2', [text('t2'), text('t3')]), text('t4')]), text('t5'), section('s3', [])];

describe('flattenTree and locateNode', () => {
  it('lists every node depth first with its place', () => {
    expect(flattenTree(plan).map((l) => [l.node.id, l.parentId, l.index, l.depth])).toEqual([
      ['s1', null, 0, 0],
      ['t1', 's1', 0, 1],
      ['s2', 's1', 1, 1],
      ['t2', 's2', 0, 2],
      ['t3', 's2', 1, 2],
      ['t4', 's1', 2, 1],
      ['t5', null, 1, 0],
      ['s3', null, 2, 0],
    ]);
    expect(locateNode(plan, 't3')).toMatchObject({ parentId: 's2', index: 1 });
    expect(locateNode(plan, 'nope')).toBeNull();
  });
});

describe('narrative order', () => {
  it('gives the texts in reading order, each once, without texts missing from disk', () => {
    expect(narrativeTextIds(plan)).toEqual(['t1', 't2', 't3', 't4', 't5']);
    expect(narrativeTextIds([text('a'), text('b', { missing: true }), text('a')])).toEqual(['a']);
  });

  it('gives the section path of each text', () => {
    const paths = sectionPaths(plan);
    expect(paths.get('t3')).toEqual(['s1', 's2']);
    expect(paths.get('t5')).toEqual([]);
  });
});

describe('canMoveInto', () => {
  it('forbids moving a section into itself or into its own descendants', () => {
    expect(canMoveInto(plan, 's1', 's2')).toBe(false);
    expect(canMoveInto(plan, 's1', 's1')).toBe(false);
    expect(canMoveInto(plan, 's2', 's1')).toBe(true);
    expect(canMoveInto(plan, 's1', null)).toBe(true);
    expect(canMoveInto(plan, 't1', 's3')).toBe(true);
  });
});

describe('dropPlacement', () => {
  it('drops before or after a sibling, counting the plan without the moved node', () => {
    // t5 before t1: index 1 inside s1, but t5 is not in s1, so t1 stays at index 0 -> before t1 is index 0
    expect(dropPlacement(plan, 't5', 't1', 'before')).toEqual({ parentId: 's1', index: 0 });
    expect(dropPlacement(plan, 't5', 't4', 'after')).toEqual({ parentId: 's1', index: 3 });
    // t1 after t4 in the same section: without t1 the list is [s2, t4]; after t4 is index 2
    expect(dropPlacement(plan, 't1', 't4', 'after')).toEqual({ parentId: 's1', index: 2 });
    expect(dropPlacement(plan, 't4', 't1', 'before')).toEqual({ parentId: 's1', index: 0 });
  });

  it('drops inside a section at its end', () => {
    expect(dropPlacement(plan, 't5', 's2', 'inside')).toEqual({ parentId: 's2', index: 2 });
    expect(dropPlacement(plan, 't2', 's2', 'inside')).toEqual({ parentId: 's2', index: 1 });
    expect(dropPlacement(plan, 't5', 's3', 'inside')).toEqual({ parentId: 's3', index: 0 });
  });

  it('refuses a drop on itself, inside a text, or inside its own descendants', () => {
    expect(dropPlacement(plan, 't1', 't1', 'before')).toBeNull();
    expect(dropPlacement(plan, 't5', 't1', 'inside')).toBeNull();
    expect(dropPlacement(plan, 's1', 's2', 'inside')).toBeNull();
    expect(dropPlacement(plan, 's1', 't2', 'before')).toBeNull();
    expect(dropPlacement(plan, 'nope', 't1', 'before')).toBeNull();
  });
});

describe('stepPlacement (keyboard moves)', () => {
  it('moves up and down among siblings, not past the ends', () => {
    expect(stepPlacement(plan, 't4', 'up')).toEqual({ parentId: 's1', index: 1 });
    expect(stepPlacement(plan, 't1', 'up')).toBeNull();
    expect(stepPlacement(plan, 't1', 'down')).toEqual({ parentId: 's1', index: 1 });
    expect(stepPlacement(plan, 't4', 'down')).toBeNull();
  });

  it('indents into the section above, at its end', () => {
    expect(stepPlacement(plan, 't4', 'indent')).toEqual({ parentId: 's2', index: 2 });
    expect(stepPlacement(plan, 't5', 'indent')).toEqual({ parentId: 's1', index: 3 });
    expect(stepPlacement(plan, 't1', 'indent')).toBeNull();
  });

  it('outdents to just after its section', () => {
    expect(stepPlacement(plan, 't2', 'outdent')).toEqual({ parentId: 's1', index: 2 });
    expect(stepPlacement(plan, 't1', 'outdent')).toEqual({ parentId: null, index: 1 });
    expect(stepPlacement(plan, 't5', 'outdent')).toBeNull();
    expect(stepPlacement(plan, 'nope', 'up')).toBeNull();
  });
});

describe('placementAfter', () => {
  it('puts a new node right after another in the same section, or at the end of the root', () => {
    expect(placementAfter(plan, 't2')).toEqual({ parentId: 's2', index: 1 });
    expect(placementAfter(plan, 't5')).toEqual({ parentId: null, index: 2 });
    expect(placementAfter(plan, null)).toEqual({ parentId: null });
    expect(placementAfter(plan, 'unknown')).toEqual({ parentId: null });
  });
});
