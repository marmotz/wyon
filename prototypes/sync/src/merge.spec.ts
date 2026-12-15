import { describe, expect, it } from 'vitest';
import { mergeData } from './merge-data';
import { mergeFile } from './merge-file';
import { mergeText } from './merge-text';

const BASE = ['Marie walked along the harbour at dawn.', 'The fog lifted slowly.', 'Paul kept the letter for years.', 'She counted the boats.'].join('\n');

describe('mergeText', () => {
  it('merges edits in different paragraphs', () => {
    const mine = BASE.replace('at dawn', 'at first light');
    const theirs = BASE.replace('for years', 'for twenty years');
    const r = mergeText(BASE, mine, theirs);
    expect(r.conflicts).toEqual([]);
    expect(r.text).toBe(BASE.replace('at dawn', 'at first light').replace('for years', 'for twenty years'));
  });

  it('merges different words inside the same paragraph', () => {
    const mine = BASE.replace('Marie walked', 'Marie strolled');
    const theirs = BASE.replace('the harbour', 'the old harbour');
    const r = mergeText(BASE, mine, theirs);
    expect(r.conflicts).toEqual([]);
    expect(r.text).toContain('Marie strolled along the old harbour at dawn.');
  });

  it('reports the same word changed two ways, keeps mine, and carries both sides', () => {
    const mine = BASE.replace('dawn', 'sunrise');
    const theirs = BASE.replace('dawn', 'daybreak');
    const r = mergeText(BASE, mine, theirs);
    expect(r.conflicts).toHaveLength(1);
    expect(r.conflicts[0]).toMatchObject({ kind: 'text', mine: expect.stringContaining('sunrise'), theirs: expect.stringContaining('daybreak'), base: expect.stringContaining('dawn') });
    expect(r.text).toContain('sunrise');
  });

  it('is not a conflict when both sides made the identical change', () => {
    const both = BASE.replace('dawn', 'sunrise');
    expect(mergeText(BASE, both, both)).toEqual({ text: both, conflicts: [] });
    const a = BASE.replace('dawn', 'sunrise').replace('boats', 'gulls');
    const b = BASE.replace('dawn', 'sunrise');
    expect(mergeText(BASE, a, b).conflicts).toEqual([]);
  });

  it('takes the changed side when the other did not move', () => {
    const edited = BASE.replace('slowly', 'quickly');
    expect(mergeText(BASE, BASE, edited).text).toBe(edited);
    expect(mergeText(BASE, edited, BASE).text).toBe(edited);
  });

  it('merges paragraphs added at different places', () => {
    const mine = 'A new opening line.\n' + BASE;
    const theirs = BASE + '\nA new closing line.';
    expect(mergeText(BASE, mine, theirs)).toEqual({ text: 'A new opening line.\n' + BASE + '\nA new closing line.', conflicts: [] });
  });

  it('reports a paragraph deleted by one and edited by the other', () => {
    const mine = BASE.replace('\nThe fog lifted slowly.', '');
    const theirs = BASE.replace('slowly', 'quickly');
    const r = mergeText(BASE, mine, theirs);
    expect(r.conflicts).toHaveLength(1);
    expect(r.conflicts[0].theirs).toContain('quickly');
  });

  it('handles empty texts', () => {
    expect(mergeText('', 'a', 'b').conflicts).toHaveLength(1);
    expect(mergeText('x', '', 'x').text).toBe('');
  });

  it('merges concurrent additions of a different paragraph to a note block without conflict when not adjacent', () => {
    const base = 'p1\np2\np3\n\n[^a]: note a\n[^m]: note m\n[^z]: note z';
    const mine = base.replace('[^a]: note a', '[^a]: note a\n[^b]: note b');
    const theirs = base.replace('[^z]: note z', '[^y]: note y\n[^z]: note z');
    expect(mergeText(base, mine, theirs).conflicts).toEqual([]);
  });

  it('property: nothing is lost when both sides append a unique word to different paragraphs', () => {
    let seed = 9;
    const rand = (): number => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
    for (let round = 0; round < 300; round++) {
      const paras = Array.from({ length: 2 + Math.floor(rand() * 8) }, (_, i) => `para${i} alpha beta gamma`);
      const base = paras.join('\n');
      const i = Math.floor(rand() * paras.length);
      let j = Math.floor(rand() * paras.length);
      if (j === i) j = (j + 1) % paras.length;
      const edit = (idx: number, word: string): string => paras.map((p, k) => (k === idx ? `${p} ${word}` : p)).join('\n');
      const r1 = mergeText(base, edit(i, 'MINE'), edit(j, 'THEIRS'));
      const r2 = mergeText(base, edit(j, 'THEIRS'), edit(i, 'MINE'));
      expect(r1.conflicts).toEqual([]);
      expect(r1.text).toContain('MINE');
      expect(r1.text).toContain('THEIRS');
      expect(r2.text).toBe(r1.text); // symmetric when there is no conflict
    }
  });
});

describe('mergeData', () => {
  it('merges different keys and takes the side that changed', () => {
    const base = { id: 'a', status: 'todo', title: 'X' };
    const r = mergeData(base, { ...base, status: 'done' }, { ...base, title: 'Y' });
    expect(r).toEqual({ value: { id: 'a', status: 'done', title: 'Y' }, conflicts: [] });
  });

  it('reports a scalar changed two ways and keeps mine', () => {
    const r = mergeData({ s: 'todo' }, { s: 'done' }, { s: 'later' });
    expect(r.value).toEqual({ s: 'done' });
    expect(r.conflicts).toEqual([{ kind: 'data', path: 's', base: 'todo', mine: 'done', theirs: 'later' }]);
  });

  it('merges link lists by target id: additions on both sides are kept', () => {
    const base = { links: [{ to: 'b' }] };
    const r = mergeData(base, { links: [{ to: 'b' }, { to: 'c' }] }, { links: [{ to: 'b' }, { to: 'd', label: 'knows' }] });
    expect(r.conflicts).toEqual([]);
    expect((r.value as { links: { to: string }[] }).links.map((l) => l.to).sort()).toEqual(['b', 'c', 'd']);
  });

  it('a link removed on one side and untouched on the other is removed', () => {
    const base = { links: [{ to: 'b' }, { to: 'c' }] };
    const r = mergeData(base, { links: [{ to: 'b' }] }, { links: [{ to: 'b' }, { to: 'c' }, { to: 'd' }] });
    expect(r.conflicts).toEqual([]);
    expect((r.value as { links: { to: string }[] }).links.map((l) => l.to).sort()).toEqual(['b', 'd']);
  });

  it('reports a link removed on one side and relabelled on the other', () => {
    const base = { links: [{ to: 'b', label: 'x' }] };
    const r = mergeData(base, { links: [] }, { links: [{ to: 'b', label: 'y' }] });
    expect(r.conflicts).toHaveLength(1);
    expect(r.conflicts[0].path).toBe('links[to=b]');
  });

  it('merges plain id lists (plan order) and reports a reorder that clashes', () => {
    const base = { plan: ['t1', 't2', 't3'] };
    expect(mergeData(base, { plan: ['t1', 't2', 't3', 't4'] }, { plan: ['t0', 't1', 't2', 't3'] })).toEqual({
      value: { plan: ['t0', 't1', 't2', 't3', 't4'] },
      conflicts: [],
    });
    const clash = mergeData(base, { plan: ['t3', 't1', 't2'] }, { plan: ['t2', 't3', 't1'] });
    expect(clash.conflicts.length).toBeGreaterThan(0);
  });

  it('key deleted against key modified is a conflict; deleted against untouched is a deletion', () => {
    expect(mergeData({ a: 1, b: 2 }, { a: 1 }, { a: 1, b: 2 }).value).toEqual({ a: 1 });
    expect(mergeData({ a: 1, b: 2 }, { a: 1 }, { a: 1, b: 3 }).conflicts).toHaveLength(1);
  });
});

describe('mergeFile (sheets and texts)', () => {
  const sheet = (fm: string, body: string): string => `---\n${fm}\n---\n${body}`;

  it('merges the front matter by key and the body by paragraph in one file', () => {
    const base = sheet('id: a\nstatus: todo\nlinks:\n  - to: b', 'Line one.\nLine two.');
    const mine = sheet('id: a\nstatus: done\nlinks:\n  - to: b', 'Line one.\nLine two.');
    const theirs = sheet('id: a\nstatus: todo\nlinks:\n  - to: b\n  - to: c', 'Line one edited.\nLine two.');
    const r = mergeFile('fiches/a.md', base, mine, theirs);
    expect(r.conflicts).toEqual([]);
    expect(r.content).toContain('status: done');
    expect(r.content).toContain('to: c');
    expect(r.content).toContain('Line one edited.');
  });

  it('keeps the original front matter text when the merge changes nothing there (no reformatting)', () => {
    const base = sheet('id: a   # my comment\nstatus:   todo', 'One.\nTwo.');
    const mine = sheet('id: a   # my comment\nstatus:   todo', 'One edited.\nTwo.');
    const theirs = sheet('id: a   # my comment\nstatus:   todo', 'One.\nTwo edited.');
    expect(mergeFile('textes/t.md', base, mine, theirs).content).toBe(sheet('id: a   # my comment\nstatus:   todo', 'One edited.\nTwo edited.'));
  });

  it('falls back to a text merge when a front matter cannot be read', () => {
    const base = sheet('id: a', 'One.\nTwo.');
    const broken = sheet('id: [unclosed', 'One edited.\nTwo.');
    const theirs = sheet('id: a', 'One.\nTwo edited.');
    const r = mergeFile('fiches/a.md', base, broken, theirs);
    expect(r.content).toContain('One edited.');
    expect(r.content).toContain('Two edited.');
  });

  it('merges a plan.yaml with a section reorder and an addition', () => {
    const base = 'plan:\n  - t1\n  - t2\n';
    const r = mergeFile('plan.yaml', base, 'plan:\n  - t1\n  - t2\n  - t3\n', 'plan:\n  - t0\n  - t1\n  - t2\n');
    expect(r.conflicts).toEqual([]);
    expect(r.content).toBe('plan:\n  - t0\n  - t1\n  - t2\n  - t3\n');
  });
});
