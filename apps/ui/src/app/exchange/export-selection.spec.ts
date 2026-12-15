import type { PlanViewNode } from '@wyon/core';
import { describe, expect, it } from 'vitest';
import { allSectionIds, allTextIds, checkState, selectionIds, setChecked } from './export-selection';

const text = (id: string): PlanViewNode => ({ kind: 'text', id, title: id });
const section = (id: string, ...children: PlanViewNode[]): PlanViewNode => ({ kind: 'section', id, title: id, children });

const plan: PlanViewNode[] = [section('p1', text('a'), text('b'), section('p1s', text('c'))), section('p2', text('d')), text('e'), section('empty')];

describe('export selection', () => {
  it('lists texts and sections in plan order', () => {
    expect(allTextIds(plan)).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect(allSectionIds(plan)).toEqual(['p1', 'p1s', 'p2', 'empty']);
  });

  it('checks and unchecks a whole section with the texts below it', () => {
    const all = new Set(allTextIds(plan));
    const without = setChecked(all, plan[0]!, false);
    expect([...without].sort()).toEqual(['d', 'e']);
    expect([...setChecked(without, plan[0]!, true)].sort()).toEqual(['a', 'b', 'c', 'd', 'e']);
  });

  it('tells whether a node is fully, partly or not checked', () => {
    const some = new Set(['a']);
    expect(checkState(some, plan[0]!)).toBe('some');
    expect(checkState(some, plan[1]!)).toBe('none');
    expect(checkState(new Set(['a', 'b', 'c']), plan[0]!)).toBe('all');
    expect(checkState(new Set(['a']), plan[3]!)).toBe('none');
  });

  it('exports the whole work (no ids) when every text is checked', () => {
    expect(selectionIds(plan, new Set(allTextIds(plan)))).toBeUndefined();
  });

  it('sends the topmost fully checked sections and the loose checked texts', () => {
    expect(selectionIds(plan, new Set(['a', 'b', 'c', 'e']))).toEqual(['p1', 'e']);
    expect(selectionIds(plan, new Set(['a', 'd']))).toEqual(['a', 'p2']);
    expect(selectionIds(plan, new Set(['c']))).toEqual(['p1s']);
  });

  it('sends an empty list when nothing is checked', () => {
    expect(selectionIds(plan, new Set())).toEqual([]);
  });
});
