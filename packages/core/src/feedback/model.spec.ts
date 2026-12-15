import { describe, expect, it } from 'vitest';
import type { ImportResult } from '../export/engine';
import { itemsFromImport, parseRound, serializeRound } from './model';

const RESULT: ImportResult = {
  exportId: 'e1',
  authors: [],
  changes: [
    { kind: 'replacement', author: 'Alice', date: '2026-12-15T10:00:00Z', before: 'old', after: 'new', textId: 't1', how: 'bookmark', paragraph: 'The old tower stood.', offset: 4 },
    { kind: 'insertion', author: 'Bob', date: '', before: '', after: ' tall', textId: null, how: 'none', paragraph: 'A tower.', offset: 7 },
  ],
  comments: [
    { id: '1', author: 'Alice', date: 'd1', text: 'Root', anchor: 'tower', resolved: false, textId: 't1', how: 'bookmark' },
    { id: '2', author: 'Bob', date: 'd2', text: 'Reply', anchor: 'tower', parentId: '1', resolved: false, textId: 't1', how: 'bookmark' },
    { id: '3', author: 'Alice', date: 'd3', text: 'Reply to the reply', anchor: 'tower', parentId: '2', resolved: false, textId: 't1', how: 'bookmark' },
    { id: '4', author: 'Bob', date: 'd4', text: 'Done', anchor: '', resolved: true, textId: null, how: 'none' },
  ],
  untracked: [{ textId: 't1', before: '', after: 'quickly', prefix: 'ran' }],
  unattached: { changes: 1, comments: 1 },
};

describe('items of an import', () => {
  const items = itemsFromImport('r1', RESULT);

  it('numbers items and keeps the context to find a change again', () => {
    expect(items.map((i) => i.id)).toEqual(['r1-1', 'r1-2', 'r1-3', 'r1-4', 'r1-5']);
    expect(items[0]).toMatchObject({ kind: 'replacement', before: 'old', after: 'new', prefix: 'The ', paragraph: 'The old tower stood.', status: 'open' });
    expect(items[1]).toMatchObject({ kind: 'insertion', textId: null, how: 'none', prefix: 'A tower' });
    expect(items[1]).not.toHaveProperty('before');
  });

  it('turns an untracked insertion into a proposal that joins with a space', () => {
    expect(items[2]).toMatchObject({ kind: 'untracked', textId: 't1', after: 'quickly', prefix: 'ran', joiner: ' ', how: 'text-match' });
  });

  it('gathers the Word replies, even to a reply, under their comment and keeps the resolved state', () => {
    expect(items[3]).toMatchObject({ kind: 'comment', text: 'Root', status: 'open' });
    expect(items[3].replies.map((r) => [r.author, r.text, r.own])).toEqual([['Bob', 'Reply', false], ['Alice', 'Reply to the reply', false]]);
    expect(items[4]).toMatchObject({ kind: 'comment', status: 'resolved', textId: null });
  });
});

describe('round file', () => {
  it('round-trips', () => {
    const round = { id: 'r1', importedAt: 'now', fileName: 'a.docx', exportId: 'e1', snapshotUsed: true, authors: [{ name: 'Alice', person: 'Editor' }, { name: 'Bob' }], items: itemsFromImport('r1', RESULT) };
    expect(parseRound(serializeRound(round))).toEqual(round);
  });

  it('reads tolerantly: damaged items are skipped, unknown values fall back', () => {
    expect(parseRound(': [')).toBeNull();
    expect(parseRound('- x')).toBeNull();
    expect(parseRound('items: []')).toBeNull();
    const round = parseRound('id: r\nitems:\n  - id: a\n    kind: comment\n    status: weird\n    how: telepathy\n  - kind: comment\n  - id: b\n    kind: rocket\n  - 7\nauthors:\n  - name: A\n  - 4\n')!;
    expect(round.items).toEqual([{ id: 'a', roundId: 'r', kind: 'comment', author: '', date: '', textId: null, how: 'none', status: 'open', replies: [] }]);
    expect(round).toMatchObject({ authors: [{ name: 'A' }], importedAt: '', fileName: '', exportId: null, snapshotUsed: false });
  });
});
