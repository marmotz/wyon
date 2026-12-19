import type { TranslocoService } from '@jsverse/transloco';

const PARTIAL = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/;

type Order = readonly ('day' | 'month' | 'year')[];

const parts = (locale: string): Intl.DateTimeFormatPart[] =>
  new Intl.DateTimeFormat(locale, { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'UTC' }).formatToParts(Date.UTC(2006, 10, 22));

/** Order of day, month and year in the numeric dates of `locale`. */
function orderOf(locale: string): Order {
  return parts(locale)
    .filter((p) => p.type === 'day' || p.type === 'month' || p.type === 'year')
    .map((p) => p.type as 'day' | 'month' | 'year');
}

/**
 * A stored date (`YYYY`, `YYYY-MM` or `YYYY-MM-DD`) written the way `locale` does, in numbers so it stays
 * editable (`01/12/2026`, `12/01/2026`). Anything else is returned as it is.
 */
export function formatDate(stored: string, locale: string): string {
  const m = PARTIAL.exec(stored);
  if (!m) {
    return stored;
  }
  const [, year, month, day] = m;
  const separator = parts(locale).find((p) => p.type === 'literal')?.value ?? '/';
  const value = { year: year!, month: month ?? '', day: day ?? '' };
  return orderOf(locale)
    .map((k) => value[k])
    .filter((v) => v !== '')
    .join(separator);
}

/** A full date typed without separators (`13022026`), cut in the order of `locale`. */
function splitCompact(digits: string, locale: string): string[] {
  let at = 0;
  return orderOf(locale).map((k) => digits.slice(at, (at += k === 'year' ? 4 : 2)));
}

/**
 * What the author typed, back to the stored form: ISO is accepted as is, otherwise numbers are read in the
 * order of `locale`. Unreadable text is returned unchanged, so the consistency check can report it.
 */
export function parseDate(text: string, locale: string): string {
  const trimmed = text.trim();
  if (PARTIAL.test(trimmed)) {
    return trimmed;
  }
  const numbers = /^\d{8}$/.test(trimmed) ? splitCompact(trimmed, locale) : trimmed.split(/\D+/).filter((n) => n !== '');
  if (numbers.length === 0 || numbers.length > 3 || !/^[\d\s./-]+$/.test(trimmed)) {
    return text;
  }
  const order = orderOf(locale).filter((k) => numbers.length === 3 || k !== 'day');
  const read: Record<string, string> = {};
  const wanted = numbers.length === 1 ? (['year'] as const) : order.slice(-numbers.length);
  wanted.forEach((k, i) => (read[k] = numbers[i]!));
  const year = read['year'];
  const month = read['month']?.padStart(2, '0');
  const day = read['day']?.padStart(2, '0');
  if (!year || year.length !== 4 || (month !== undefined && !/^(0[1-9]|1[0-2])$/.test(month)) || (day !== undefined && !/^(0[1-9]|[12]\d|3[01])$/.test(day))) {
    return text;
  }
  return [year, month, day].filter((v) => v !== undefined).join('-');
}

/** Hint for an empty date field, e.g. `31/12/2026`. */
export const datePlaceholder = (locale: string): string => formatDate('2026-12-31', locale);

const instant = (iso: string, locale: string, options: Intl.DateTimeFormatOptions): string => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : new Intl.DateTimeFormat(locale, options).format(date);
};

/** The day of a timestamp, for reading (`19 déc. 2026`). Anything unreadable is returned as it is. */
export const formatDay = (iso: string, locale: string): string => instant(iso, locale, { dateStyle: 'medium' });

const pad = (n: number): string => String(n).padStart(2, '0');

/**
 * The day and time of a timestamp, for reading (`19 déc. 2026 à 20h46`), in the interface language. Anything
 * unreadable is returned as it is.
 */
export function formatTimestamp(iso: string, transloco: TranslocoService): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return transloco.translate('date.timestamp', { date: formatDay(iso, transloco.getActiveLang()), hour: pad(date.getHours()), minute: pad(date.getMinutes()) });
}
