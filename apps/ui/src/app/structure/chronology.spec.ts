import { describe, expect, it } from 'vitest';
import { chronologyGaps, chronologyStep, columnOf } from './chronology';
import { arcColor, arcLetter, ARC_COLORS } from './arc-colors';

const columns = [['a'], ['b', 'c'], ['d'], ['e']];

describe('chronologyStep', () => {
  it('moves one column earlier: between the column before the one it jumps over, and that one', () => {
    expect(chronologyStep(columns, 'd', -1)).toEqual({ previous: 'a', next: 'b' });
    expect(chronologyStep(columns, 'b', -1)).toEqual({ previous: null, next: 'a' });
  });

  it('moves one column later', () => {
    expect(chronologyStep(columns, 'a', 1)).toEqual({ previous: 'c', next: 'd' });
    expect(chronologyStep(columns, 'd', 1)).toEqual({ previous: 'e', next: null });
  });

  it('does nothing at the ends or for an unknown entry', () => {
    expect(chronologyStep(columns, 'a', -1)).toBeNull();
    expect(chronologyStep(columns, 'e', 1)).toBeNull();
    expect(chronologyStep(columns, 'zz', 1)).toBeNull();
    expect(columnOf(columns, 'c')).toBe(1);
  });
});

describe('chronologyGaps', () => {
  it('gives one gap before, between and after the columns', () => {
    expect(chronologyGaps(columns)).toEqual([
      { previous: null, next: 'a' },
      { previous: 'a', next: 'b' },
      { previous: 'c', next: 'd' },
      { previous: 'd', next: 'e' },
      { previous: 'e', next: null },
    ]);
    expect(chronologyGaps([])).toEqual([{ previous: null, next: null }]);
  });
});

describe('arc colours', () => {
  it('cycles through the palette and gives each arc a letter', () => {
    expect(arcColor(0)).toBe(ARC_COLORS[0]);
    expect(arcColor(ARC_COLORS.length)).toBe(ARC_COLORS[0]);
    expect([arcLetter(0), arcLetter(1), arcLetter(25), arcLetter(26)]).toEqual(['A', 'B', 'Z', 'A1']);
  });
});
