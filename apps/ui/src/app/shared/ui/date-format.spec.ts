import { describe, expect, it } from 'vitest';
import { datePlaceholder, formatDate, formatDay, parseDate } from './date-format';

describe('date format', () => {
  it('writes a stored date the way the locale does, partial dates included', () => {
    expect(formatDate('2026-12-01', 'fr')).toBe('01/12/2026');
    expect(formatDate('2026-12-01', 'en-GB')).toBe('01/12/2026');
    expect(formatDate('2026-12-01', 'en-US')).toBe('12/01/2026');
    expect(formatDate('2026-12', 'fr')).toBe('12/2026');
    expect(formatDate('2026-12', 'en-US')).toBe('12/2026');
    expect(formatDate('1987', 'fr')).toBe('1987');
  });

  it('leaves anything that is not a stored date unchanged', () => {
    expect(formatDate('soon', 'fr')).toBe('soon');
    expect(formatDate('', 'fr')).toBe('');
  });

  it('reads what was typed in the order of the locale, and ISO in any locale', () => {
    expect(parseDate('01/12/2026', 'fr')).toBe('2026-12-01');
    expect(parseDate('12/01/2026', 'en-US')).toBe('2026-12-01');
    expect(parseDate('1/2/2026', 'fr')).toBe('2026-02-01');
    expect(parseDate('12/2026', 'fr')).toBe('2026-12');
    expect(parseDate('1987', 'en-US')).toBe('1987');
    expect(parseDate('2026-12-01', 'en-US')).toBe('2026-12-01');
  });

  it('reads a full date typed without separators, in the order of the locale', () => {
    expect(parseDate('13022026', 'fr')).toBe('2026-02-13');
    expect(parseDate('02132026', 'en-US')).toBe('2026-02-13');
    expect(parseDate('32022026', 'fr')).toBe('32022026');
  });

  it('returns unreadable text unchanged, so the consistency check can report it', () => {
    expect(parseDate('soon', 'fr')).toBe('soon');
    expect(parseDate('32/13/2026', 'fr')).toBe('32/13/2026');
    expect(parseDate('', 'fr')).toBe('');
  });

  it('gives a placeholder in the locale format', () => {
    expect(datePlaceholder('fr')).toBe('31/12/2026');
    expect(datePlaceholder('en-US')).toBe('12/31/2026');
  });

  it('writes the day of a timestamp for reading in the locale, and returns anything else untouched', () => {
    const iso = '2026-12-15T12:00:00.000Z';
    expect(formatDay(iso, 'fr')).toBe('15 déc. 2026');
    expect(formatDay(iso, 'en-US')).toBe('Dec 15, 2026');
    expect(formatDay('not a date', 'fr')).toBe('not a date');
  });
});
