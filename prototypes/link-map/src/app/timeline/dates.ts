/** A date known to some precision, as an inclusive interval of days since 1970-01-01. */
export interface DateInterval {
  readonly start: number;
  readonly end: number;
}

const PATTERN = /^(-?\d{1,6})(?:-(\d{2})(?:-(\d{2}))?)?$/;

function isLeap(year: number): boolean {
  const mod = (n: number, m: number): number => ((n % m) + m) % m;
  return mod(year, 4) === 0 && (mod(year, 100) !== 0 || mod(year, 400) === 0);
}

function daysInMonth(year: number, month: number): number {
  return [31, isLeap(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
}

/** Days from 1970-01-01 in the proleptic Gregorian calendar, valid for negative years. */
function daysFromCivil(year: number, month: number, day: number): number {
  const y = month <= 2 ? year - 1 : year;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const doy = Math.floor((153 * (month + (month > 2 ? -3 : 9)) + 2) / 5) + day - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

/**
 * Parses `YYYY`, `YYYY-MM` or `YYYY-MM-DD` (year may be negative). The result covers the whole
 * year or month when the precision is lower, so "1950" and "1950-03-02" can be compared fairly.
 * Returns null for anything else.
 */
export function parsePartialDate(text: string): DateInterval | null {
  const match = PATTERN.exec(text.trim());
  if (!match) {
    return null;
  }
  const year = Number(match[1]);
  if (match[2] === undefined) {
    return { start: daysFromCivil(year, 1, 1), end: daysFromCivil(year, 12, 31) };
  }
  const month = Number(match[2]);
  if (month < 1 || month > 12) {
    return null;
  }
  if (match[3] === undefined) {
    return { start: daysFromCivil(year, month, 1), end: daysFromCivil(year, month, daysInMonth(year, month)) };
  }
  const day = Number(match[3]);
  if (day < 1 || day > daysInMonth(year, month)) {
    return null;
  }
  const value = daysFromCivil(year, month, day);
  return { start: value, end: value };
}

/** True when `a` ends strictly before `b` starts: the order is certain. */
export function isBefore(a: DateInterval, b: DateInterval): boolean {
  return a.end < b.start;
}
