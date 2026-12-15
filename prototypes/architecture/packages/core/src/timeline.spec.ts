import { describe, expect, it } from 'vitest';
import { TimelineEntry, clearRelations, layoutTimeline, placeBetween, repairTimeline, setRelation } from './timeline';

const e = (id: string, extra: Partial<TimelineEntry> = {}): TimelineEntry => ({ id, title: id.toUpperCase(), ...extra });
const kinds = (entries: TimelineEntry[]): string[] => layoutTimeline(entries).issues.map((i) => i.kind).sort();
const cols = (entries: TimelineEntry[]): string[][] => layoutTimeline(entries).columns.map((c) => [...c]);

describe('layoutTimeline: relations only', () => {
  it('orders a simple chain', () => {
    let entries = [e('a'), e('b'), e('c')];
    entries = setRelation(entries, 'a', 'before', 'b');
    entries = setRelation(entries, 'b', 'before', 'c');
    expect(cols(entries)).toEqual([['a'], ['b'], ['c']]);
    expect(kinds(entries)).toEqual([]);
  });

  it('puts same-time entries in the same column', () => {
    let entries = [e('a'), e('b'), e('c')];
    entries = setRelation(entries, 'a', 'same-time', 'b');
    entries = setRelation(entries, 'b', 'before', 'c');
    expect(cols(entries)).toEqual([['a', 'b'], ['c']]);
  });

  it('uses the longest path for the column of a join', () => {
    let entries = [e('a'), e('b'), e('c'), e('d')];
    entries = setRelation(entries, 'a', 'before', 'b');
    entries = setRelation(entries, 'b', 'before', 'c');
    entries = setRelation(entries, 'a', 'before', 'c');
    entries = setRelation(entries, 'd', 'before', 'c');
    expect(layoutTimeline(entries).columnOf.get('c')).toBe(2);
    expect(layoutTimeline(entries).columnOf.get('d')).toBe(0);
  });

  it('places unrelated entries in the first column without inventing an order', () => {
    expect(cols([e('a'), e('b')])).toEqual([['a', 'b']]);
  });

  it('is symmetric by construction: both sides are written, so there is no issue', () => {
    const entries = setRelation([e('a'), e('b')], 'a', 'after', 'b');
    expect(entries.find((x) => x.id === 'a')!.after).toEqual(['b']);
    expect(entries.find((x) => x.id === 'b')!.before).toEqual(['a']);
    expect(kinds(entries)).toEqual([]);
  });
});

describe('layoutTimeline: dates', () => {
  it('computes an order from dates alone', () => {
    const entries = [e('late', { date: '2001-03-30' }), e('early', { date: '2001-01-01' }), e('mid', { date: '2001-02' })];
    expect(cols(entries)).toEqual([['early'], ['mid'], ['late']]);
  });

  it('keeps overlapping dates unordered (same column)', () => {
    const entries = [e('year', { date: '1950' }), e('day', { date: '1950-03-02' })];
    expect(cols(entries)).toEqual([['year', 'day']]);
  });

  it('mixes dates and relations: an undated entry follows a dated one', () => {
    let entries = [e('a', { date: '1900' }), e('b', { date: '1950' }), e('x')];
    entries = setRelation(entries, 'x', 'after', 'b');
    expect(cols(entries)).toEqual([['a'], ['b'], ['x']]);
  });

  it('places an undated entry between two dated ones through relations', () => {
    let entries = [e('a', { date: '1900' }), e('c', { date: '1950' }), e('x')];
    entries = setRelation(entries, 'x', 'after', 'a');
    entries = setRelation(entries, 'x', 'before', 'c');
    expect(cols(entries)).toEqual([['a'], ['x'], ['c']]);
  });

  it('works with negative years', () => {
    expect(cols([e('ad', { date: '0010' }), e('bc', { date: '-0050' })])).toEqual([['bc'], ['ad']]);
  });

  it('reports a relation that contradicts the dates', () => {
    const entries = setRelation([e('a', { date: '2000' }), e('b', { date: '1990' })], 'a', 'before', 'b');
    expect(kinds(entries)).toContain('date-contradiction');
    expect(layoutTimeline(entries).columnOf.size).toBe(2);
  });

  it('reports same-time with clearly different dates', () => {
    const entries = setRelation([e('a', { date: '1900' }), e('b', { date: '2000' })], 'a', 'same-time', 'b');
    expect(kinds(entries)).toContain('date-contradiction');
  });

  it('reports an invalid date and still places the entry', () => {
    const entries = [e('a', { date: 'next tuesday' }), e('b')];
    expect(kinds(entries)).toEqual(['invalid-date']);
    expect(layoutTimeline(entries).columnOf.size).toBe(2);
  });
});

describe('layoutTimeline: broken input never breaks the layout', () => {
  it('reports a cycle and still places every entry', () => {
    let entries = [e('a'), e('b'), e('c'), e('z')];
    entries = setRelation(entries, 'a', 'before', 'b');
    entries = setRelation(entries, 'b', 'before', 'c');
    entries = setRelation(entries, 'c', 'before', 'a');
    entries = setRelation(entries, 'c', 'before', 'z');
    const layout = layoutTimeline(entries);
    expect(layout.issues.some((i) => i.kind === 'cycle' && ['a', 'b', 'c'].every((id) => i.ids.includes(id)))).toBe(true);
    expect(layout.columnOf.size).toBe(4);
    expect(layout.columnOf.get('z')!).toBeGreaterThan(layout.columnOf.get('a')!);
  });

  it('reports a before-and-same-time contradiction as a cycle', () => {
    let entries = [e('a'), e('b')];
    entries = setRelation(entries, 'a', 'same-time', 'b');
    entries = setRelation(entries, 'a', 'before', 'b');
    expect(kinds(entries)).toContain('cycle');
  });

  it('reports one-sided relations and unknown or self references', () => {
    const entries = [e('a', { after: ['b', 'ghost', 'a'] }), e('b')];
    expect(kinds(entries)).toEqual(['missing-reverse', 'self-reference', 'unknown-reference']);
    expect(cols(entries)).toEqual([['b'], ['a']]);
  });

  it('handles an empty timeline', () => {
    expect(layoutTimeline([])).toMatchObject({ columns: [], issues: [] });
  });

  it('handles 1000 entries quickly', () => {
    const entries: TimelineEntry[] = Array.from({ length: 1000 }, (_, i) =>
      e(`n${i}`, i % 3 === 0 ? { date: String(1000 + i) } : {}),
    );
    let linked = entries;
    for (let i = 1; i < 1000; i += 2) {
      linked = setRelation(linked, `n${i - 1}`, 'before', `n${i}`);
    }
    const t0 = performance.now();
    const layout = layoutTimeline(linked);
    expect(performance.now() - t0).toBeLessThan(2000);
    expect(layout.columnOf.size).toBe(1000);
  });
});

describe('edits', () => {
  it('drop between two entries writes relations on both sides and replaces old ones', () => {
    let entries = [e('a'), e('b'), e('x')];
    entries = setRelation(entries, 'x', 'before', 'a');
    entries = placeBetween(entries, 'x', 'a', 'b');
    expect(cols(entries)).toEqual([['a'], ['x'], ['b']]);
    expect(entries.find((v) => v.id === 'a')!.before).toEqual(['x']);
    expect(entries.find((v) => v.id === 'a')!.after).toEqual([]);
    expect(kinds(entries)).toEqual([]);
  });

  it('drop at the start or the end only sets one side', () => {
    const entries = placeBetween([e('a'), e('x')], 'x', 'a', null);
    expect(cols(entries)).toEqual([['a'], ['x']]);
  });

  it('clears relations on both sides', () => {
    const entries = clearRelations(setRelation([e('a'), e('b')], 'a', 'before', 'b'), 'a');
    expect(entries.find((v) => v.id === 'b')!.after).toEqual([]);
  });

  it('repairs one-sided relations and drops dangling references without deleting valid ones', () => {
    const broken = [e('a', { after: ['b', 'ghost'] }), e('b')];
    const fixed = repairTimeline(broken);
    expect(fixed.find((v) => v.id === 'b')!.before).toEqual(['a']);
    expect(fixed.find((v) => v.id === 'a')!.after).toEqual(['b']);
    expect(layoutTimeline(fixed).issues).toEqual([]);
  });

  it('does not mutate its input', () => {
    const input = [e('a'), e('b')];
    const snapshot = JSON.stringify(input);
    setRelation(input, 'a', 'before', 'b');
    placeBetween(input, 'a', null, 'b');
    expect(JSON.stringify(input)).toBe(snapshot);
  });
});
