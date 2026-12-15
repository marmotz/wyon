import { diffHunks } from '@wyon/core';
import { describe, expect, it } from 'vitest';
import { buildDiffRows, formatSavedAt } from './diff-rows';

describe('buildDiffRows', () => {
  it('returns one context row for identical texts', () => {
    expect(buildDiffRows('Same words here.', [])).toEqual([{ kind: 'context', text: 'Same words here.', shortened: false }]);
  });

  it('puts the blocks between the unchanged prose, indexed like the comparison', () => {
    const current = 'The rain stopped. The sky cleared. Nobody came.';
    const previous = 'The rain stopped. The sky darkened. Nobody came.';
    const hunks = diffHunks(previous, current);
    const rows = buildDiffRows(current, hunks);
    const blocks = rows.filter((r) => r.kind === 'hunk');
    expect(blocks).toHaveLength(hunks.length);
    expect(blocks[0]).toMatchObject({ index: 0, current: hunks[0]!.newText, previous: hunks[0]!.oldText });
    // current prose is rebuilt exactly from the rows
    const rebuilt = rows.map((r) => (r.kind === 'context' ? r.text : r.current)).join('');
    expect(rebuilt).toBe(current);
  });

  it('shows a pure addition and a pure deletion with an empty side', () => {
    const added = buildDiffRows('One two three.', diffHunks('One three.', 'One two three.'));
    expect(added.find((r) => r.kind === 'hunk')).toMatchObject({ previous: '' });
    const removed = buildDiffRows('One three.', diffHunks('One two three.', 'One three.'));
    expect(removed.find((r) => r.kind === 'hunk')).toMatchObject({ current: '' });
  });

  it('shortens long unchanged prose in the middle and keeps the edge next to a block', () => {
    const filler = 'word '.repeat(200);
    const current = `${filler}CHANGED ${filler}`;
    const rows = buildDiffRows(current, diffHunks(`${filler}ORIGINAL ${filler}`, current));
    const contexts = rows.filter((r) => r.kind === 'context');
    expect(contexts.every((r) => r.shortened)).toBe(true);
    expect(contexts[0]!.text.length).toBeLessThan(300);
    expect(contexts[0]!.text.endsWith('word ')).toBe(true);
  });
});

describe('formatSavedAt', () => {
  it('formats an ISO date and returns anything else untouched', () => {
    expect(formatSavedAt('2026-12-15T10:00:00.000Z', 'en-GB')).toContain('2026');
    expect(formatSavedAt('not a date')).toBe('not a date');
  });
});
