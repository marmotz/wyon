import { describe, expect, it } from 'vitest';
import { LinkedSheet, checkLinks, declareLink, neighbours, removeLink, repairLinks } from './links';

const sheets = (): LinkedSheet[] => [
  { id: 'a', links: [] },
  { id: 'b', links: [] },
  { id: 'c', links: [] },
];

describe('sheet links written in both files', () => {
  it('writes the link in both sheets with their own labels', () => {
    const result = declareLink(sheets(), 'a', 'b', 'father of', 'son of');
    expect(result.find((s) => s.id === 'a')!.links).toEqual([{ to: 'b', label: 'father of' }]);
    expect(result.find((s) => s.id === 'b')!.links).toEqual([{ to: 'a', label: 'son of' }]);
    expect(result.find((s) => s.id === 'c')!.links).toEqual([]);
    expect(checkLinks(result)).toEqual([]);
  });

  it('does not duplicate a link and updates its label', () => {
    let result = declareLink(sheets(), 'a', 'b', 'knows');
    result = declareLink(result, 'a', 'b', 'friend of');
    expect(result.find((s) => s.id === 'a')!.links).toEqual([{ to: 'b', label: 'friend of' }]);
    expect(result.find((s) => s.id === 'b')!.links).toEqual([{ to: 'a' }]);
  });

  it('refuses a link from a sheet to itself', () => {
    expect(declareLink(sheets(), 'a', 'a')).toEqual(sheets());
  });

  it('removes the link from both sheets', () => {
    const result = removeLink(declareLink(sheets(), 'a', 'b'), 'a', 'b');
    expect(result.every((s) => s.links.length === 0)).toBe(true);
  });

  it('does not mutate its input', () => {
    const input = sheets();
    const snapshot = JSON.stringify(input);
    declareLink(input, 'a', 'b');
    removeLink(input, 'a', 'b');
    expect(JSON.stringify(input)).toBe(snapshot);
  });
});

describe('link consistency check', () => {
  it('detects a missing reverse, an unknown target, a self link and a duplicate', () => {
    const broken: LinkedSheet[] = [
      { id: 'a', links: [{ to: 'b' }, { to: 'zzz' }, { to: 'a' }, { to: 'b' }] },
      { id: 'b', links: [] },
    ];
    const kinds = checkLinks(broken).map((i) => `${i.kind}:${i.from}>${i.to}`).sort();
    expect(kinds).toEqual(['duplicate-link:a>b', 'missing-reverse:a>b', 'self-link:a>a', 'unknown-target:a>zzz']);
  });

  it('keeps reading a one-sided link (union of both directions)', () => {
    const oneSided: LinkedSheet[] = [{ id: 'a', links: [{ to: 'b' }] }, { id: 'b', links: [] }];
    expect(neighbours(oneSided, 'b')).toEqual(['a']);
    expect(neighbours(oneSided, 'a')).toEqual(['b']);
  });

  it('ignores unknown targets when listing neighbours', () => {
    expect(neighbours([{ id: 'a', links: [{ to: 'ghost' }] }], 'a')).toEqual([]);
  });

  it('repairs a missing reverse without deleting anything', () => {
    const broken: LinkedSheet[] = [{ id: 'a', links: [{ to: 'b', label: 'x' }, { to: 'ghost' }] }, { id: 'b', links: [] }];
    const fixed = repairLinks(broken);
    expect(fixed.find((s) => s.id === 'b')!.links).toEqual([{ to: 'a' }]);
    expect(fixed.find((s) => s.id === 'a')!.links).toEqual(broken[0].links);
  });
});
