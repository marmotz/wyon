import { describe, expect, it } from 'vitest';
import { matchSegments } from './match-segments';

describe('matchSegments', () => {
  it('marks the first match, ignoring case and accents', () => {
    expect(matchSegments('Éléonore Martin', 'eleo')).toEqual([
      { text: 'Éléo', match: true },
      { text: 'nore Martin', match: false },
    ]);
    expect(matchSegments('illuminati', 'MIN')).toEqual([
      { text: 'illu', match: false },
      { text: 'min', match: true },
      { text: 'ati', match: false },
    ]);
  });

  it('returns one plain segment without a match or without a query', () => {
    expect(matchSegments('youpi', 'zz')).toEqual([{ text: 'youpi', match: false }]);
    expect(matchSegments('youpi', '  ')).toEqual([{ text: 'youpi', match: false }]);
  });

  it('handles a match at the very start and at the very end', () => {
    expect(matchSegments('abc', 'a')).toEqual([
      { text: 'a', match: true },
      { text: 'bc', match: false },
    ]);
    expect(matchSegments('abc', 'c')).toEqual([
      { text: 'ab', match: false },
      { text: 'c', match: true },
    ]);
  });
});
