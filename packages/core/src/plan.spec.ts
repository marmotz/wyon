import { describe, expect, it } from 'vitest';
import {
  emptyPlan,
  flattenPlan,
  insertNode,
  liftChildren,
  locate,
  moveNode,
  narrativeOrder,
  parsePlan,
  removeNode,
  serializePlan,
  updateSection,
  type Plan,
  type PlanNode,
} from './plan';

const section = (id: string, children: PlanNode[] = []): PlanNode => ({ kind: 'section', id, title: id.toUpperCase(), children, extra: {} });
const text = (id: string): PlanNode => ({ kind: 'text', id });
const plan = (items: PlanNode[]): Plan => ({ ...emptyPlan(), items });
const ids = (p: Plan): string[] => flattenPlan(p.items).map((e) => e.node.id);

const SOURCE = `version: 1
items:
  - section: s1
    title: Part one
    label: part
    summary: Opening
    notes: remember
    items:
      - text: t1
      - section: s2
        title: Nested
        items:
          - text: t2
    colour: red
  - text: t3
future: kept
`;

describe('plan.yaml', () => {
  it('parses sections, texts, nesting and unknown keys', () => {
    const p = parsePlan(SOURCE);
    expect(p.version).toBe(1);
    expect(p.extra).toEqual({ future: 'kept' });
    expect(ids(p)).toEqual(['s1', 't1', 's2', 't2', 't3']);
    expect(p.items[0]).toMatchObject({ kind: 'section', id: 's1', title: 'Part one', label: 'part', summary: 'Opening', notes: 'remember', extra: { colour: 'red' } });
    expect(p.readIssues).toEqual([]);
  });

  it('round-trips deterministically', () => {
    const once = serializePlan(parsePlan(SOURCE));
    expect(once).toBe(SOURCE);
    expect(serializePlan(parsePlan(once))).toBe(once);
  });

  it('writes an empty plan and reads an empty file', () => {
    expect(serializePlan(emptyPlan())).toBe('version: 1\nitems: []\n');
    expect(parsePlan('')).toEqual(emptyPlan());
    expect(parsePlan('version: 1\nitems: []\n').items).toEqual([]);
  });

  it('is tolerant: bad entries are skipped and reported, nothing throws', () => {
    const p = parsePlan('items:\n  - 5\n  - {foo: bar}\n  - {section: s, title: 3, label: [x]}\n  - text: t\n');
    expect(ids(p)).toEqual(['s', 't']);
    expect(p.readIssues.length).toBeGreaterThanOrEqual(3);
    expect(parsePlan('items: nope').readIssues).toHaveLength(1);
    expect(parsePlan(': [').readIssues[0].reason).toMatch(/YAML/);
    expect(parsePlan('- a\n- b').readIssues[0].reason).toMatch(/mapping/);
  });
});

describe('pure plan edits', () => {
  const base = plan([section('a', [text('t1'), text('t2')]), section('b'), text('t3')]);

  it('narrative order is the depth-first order of texts, each once', () => {
    expect(narrativeOrder(base)).toEqual(['t1', 't2', 't3']);
    expect(narrativeOrder(plan([text('x'), section('s', [text('x'), text('y')])]))).toEqual(['x', 'y']);
  });

  it('locate gives parent and index', () => {
    expect(locate(base.items, 't2')).toMatchObject({ parentId: 'a', index: 1 });
    expect(locate(base.items, 't3')).toMatchObject({ parentId: null, index: 2 });
    expect(locate(base.items, 'nope')).toBeNull();
  });

  it('inserts at an index, at the end, in a section, and clamps', () => {
    expect(ids(insertNode(base, text('n'), 'a', 1))).toEqual(['a', 't1', 'n', 't2', 'b', 't3']);
    expect(ids(insertNode(base, text('n'), null))).toEqual(['a', 't1', 't2', 'b', 't3', 'n']);
    expect(ids(insertNode(base, text('n'), null, 0))[0]).toBe('n');
    expect(ids(insertNode(base, text('n'), 'b', 99))).toContain('n');
    expect(() => insertNode(base, text('n'), 'zzz')).toThrow(/no section/);
    expect(() => insertNode(base, text('n'), 't1')).toThrow(/no section/);
  });

  it('removes a node with its descendants', () => {
    expect(ids(removeNode(base, 'a'))).toEqual(['b', 't3']);
    expect(ids(removeNode(base, 't2'))).toEqual(['a', 't1', 'b', 't3']);
    expect(ids(removeNode(base, 'nope'))).toEqual(ids(base));
  });

  it('moves within a parent (index is the final position) and across parents', () => {
    expect(ids(moveNode(base, 't1', 'a', 1))).toEqual(['a', 't2', 't1', 'b', 't3']);
    expect(ids(moveNode(base, 't3', 'a', 0))).toEqual(['a', 't3', 't1', 't2', 'b']);
    expect(ids(moveNode(base, 'a', 'b'))).toEqual(['b', 'a', 't1', 't2', 't3']);
    expect(ids(moveNode(base, 't1', null, 0))[0]).toBe('t1');
  });

  it('refuses to move a section into itself or its descendants, or an unknown node', () => {
    const nested = plan([section('a', [section('b', [section('c')])])]);
    expect(() => moveNode(nested, 'a', 'a')).toThrow(/into itself/);
    expect(() => moveNode(nested, 'a', 'c')).toThrow(/into itself/);
    expect(() => moveNode(nested, 'zzz', null)).toThrow(/not in the plan/);
    expect(() => moveNode(nested, 'c', 'zzz')).toThrow(/no section/);
  });

  it('never mutates its input', () => {
    const frozen = JSON.stringify(base);
    moveNode(base, 't1', 'b');
    removeNode(base, 'a');
    insertNode(base, text('n'), 'a');
    liftChildren(base, 'a');
    expect(JSON.stringify(base)).toBe(frozen);
  });

  it('updates a section and lifts its children', () => {
    const renamed = updateSection(base, 'a', (s) => ({ ...s, title: 'New' }));
    expect(renamed.items[0]).toMatchObject({ title: 'New' });
    expect(ids(liftChildren(base, 'a'))).toEqual(['t1', 't2', 'b', 't3']);
  });
});
