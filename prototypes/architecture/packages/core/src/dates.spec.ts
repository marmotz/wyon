import { describe, expect, it } from 'vitest';
import { isBefore, parsePartialDate } from './dates';

describe('parsePartialDate', () => {
  it('parses a full date as a single day', () => {
    const d = parsePartialDate('1970-01-01')!;
    expect(d).toEqual({ start: 0, end: 0 });
  });

  it('covers the whole year or month for lower precision', () => {
    const year = parsePartialDate('1970')!;
    expect(year).toEqual({ start: 0, end: 364 });
    const feb = parsePartialDate('1972-02')!;
    expect(feb.end - feb.start).toBe(28);
  });

  it('handles leap years and century rules', () => {
    expect(parsePartialDate('2000-02-29')).not.toBeNull();
    expect(parsePartialDate('1900-02-29')).toBeNull();
    expect(parsePartialDate('2023-02-29')).toBeNull();
  });

  it('handles negative years', () => {
    const bc = parsePartialDate('-0044-03-15')!;
    const ad = parsePartialDate('0001-01-01')!;
    expect(isBefore(bc, ad)).toBe(true);
    expect(parsePartialDate('-100')!.end).toBeLessThan(parsePartialDate('-99')!.start);
  });

  it('rejects malformed input', () => {
    for (const bad of ['', 'abc', '1950-13', '1950-00-10', '1950-04-31', '19500-', '1950/03/02', '1950-3-2']) {
      expect(parsePartialDate(bad)).toBeNull();
    }
  });

  it('orders a precise date inside a less precise one as uncertain', () => {
    const year = parsePartialDate('1950')!;
    const day = parsePartialDate('1950-03-02')!;
    expect(isBefore(year, day)).toBe(false);
    expect(isBefore(day, year)).toBe(false);
    expect(isBefore(parsePartialDate('1949-12-31')!, day)).toBe(true);
  });
});
