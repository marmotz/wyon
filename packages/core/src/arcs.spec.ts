import { describe, expect, it } from 'vitest';
import { arcOfTag, arcSpan, arcTag, arcsOf, collectArcs, renameArcTag, withArc, withoutArc } from './arcs';

describe('arc tags', () => {
  it('reads and writes the tag of an arc', () => {
    expect(arcOfTag('arc:Revenge')).toBe('Revenge');
    expect(arcOfTag('arc:')).toBeNull();
    expect(arcOfTag('hero')).toBeNull();
    expect(arcTag('  Revenge ')).toBe('arc:Revenge');
    expect(arcsOf(['hero', 'arc:A', 'arc:B'])).toEqual(['A', 'B']);
  });

  it('adds and removes an arc without touching other tags, once', () => {
    expect(withArc(['x'], 'A')).toEqual(['x', 'arc:A']);
    expect(withArc(['arc:A'], 'A')).toEqual(['arc:A']);
    expect(withoutArc(['x', 'arc:A'], 'A')).toEqual(['x']);
  });

  it('renames an arc in place and merges onto an existing one', () => {
    expect(renameArcTag(['a', 'arc:Old', 'b'], 'Old', 'New')).toEqual(['a', 'arc:New', 'b']);
    expect(renameArcTag(['arc:Old', 'arc:New'], 'Old', 'New')).toEqual(['arc:New']);
  });
});

describe('collectArcs', () => {
  it('groups texts by arc, keeping the given order, sorted by name', () => {
    const arcs = collectArcs([
      { id: 't1', tags: ['arc:Zeta', 'arc:Alpha'] },
      { id: 't2', tags: ['other'] },
      { id: 't3', tags: ['arc:Alpha', 'arc:Alpha'] },
    ]);
    expect(arcs).toEqual([
      { name: 'Alpha', textIds: ['t1', 't3'] },
      { name: 'Zeta', textIds: ['t1'] },
    ]);
  });

  it('gives the stretch an arc crosses in the narrative order', () => {
    const arc = { name: 'A', textIds: ['t4', 't1'] };
    expect(arcSpan(['t1', 't2', 't3', 't4'], arc)).toEqual({ first: 0, last: 3 });
    expect(arcSpan(['t2'], arc)).toBeNull();
  });
});
