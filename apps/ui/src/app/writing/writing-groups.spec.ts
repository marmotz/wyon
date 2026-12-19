import type { ProgressNode } from '@wyon/core';
import { describe, expect, it } from 'vitest';
import { textGroups } from './writing-groups';

const text = (id: string): Extract<ProgressNode, { kind: 'text' }> => ({ kind: 'text', id, title: id, words: 1 });
const section = (title: string, children: readonly ProgressNode[]): ProgressNode => ({
  kind: 'section', id: title, title, words: 0, textCount: 0, byStatus: {}, children,
});

describe('textGroups', () => {
  it('keeps the narrative order, names each group by its sections and puts unplaced texts last', () => {
    const groups = textGroups({
      items: [text('a'), section('Part', [section('Chapter', [text('b')]), text('c')]), text('d'), section('Empty', [])],
      unplaced: [text('z')],
    });
    expect(groups.map((g) => [g.path.join('/'), g.unplaced, g.texts.map((t) => t.id)])).toEqual([
      ['', false, ['a']],
      ['Part/Chapter', false, ['b']],
      ['Part', false, ['c']],
      ['', false, ['d']],
      ['', true, ['z']],
    ]);
    expect(new Set(groups.map((g) => g.id)).size).toBe(groups.length);
  });
});
