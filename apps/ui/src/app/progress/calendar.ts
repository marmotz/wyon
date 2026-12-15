import type { DayEntry } from '@wyon/core';

/** One square of the writing calendar (D88). */
export interface CalendarCell {
  /** `YYYY-MM-DD`. */
  readonly date: string;
  /** Net words written that day (never negative here). */
  readonly net: number;
  /** 0 (nothing) to 4 (the most written in the period). */
  readonly level: 0 | 1 | 2 | 3 | 4;
  /** False for the days of the first week that come before the period, and for days after today. */
  readonly inRange: boolean;
}

export interface CalendarGrid {
  /** Columns, oldest first; each holds 7 cells, Monday to Sunday. */
  readonly weeks: readonly (readonly CalendarCell[])[];
  readonly max: number;
}

const DAY_MS = 86_400_000;

const toTime = (day: string): number => Date.parse(`${day}T00:00:00Z`);
const toDay = (time: number): string => new Date(time).toISOString().slice(0, 10);

/** Monday is 0. */
export function weekdayOf(day: string): number {
  return (new Date(toTime(day)).getUTCDay() + 6) % 7;
}

export function shiftDay(day: string, delta: number): string {
  return toDay(toTime(day) + delta * DAY_MS);
}

function levelOf(net: number, max: number): CalendarCell['level'] {
  if (net <= 0 || max <= 0) {
    return 0;
  }
  return Math.min(4, Math.max(1, Math.ceil((net / max) * 4))) as CalendarCell['level'];
}

/**
 * Lays the days out like the contribution calendar of a code forge: one column per week, Monday on top, the
 * darker the more was written. The grid ends with the week of `today` and goes back `weekCount` weeks.
 */
export function buildCalendar(entries: readonly DayEntry[], today: string, weekCount = 53): CalendarGrid {
  const net = new Map(entries.map((e) => [e.date, Math.max(0, e.net)]));
  const max = Math.max(0, ...net.values());
  const lastMonday = shiftDay(today, -weekdayOf(today));
  const first = shiftDay(lastMonday, -(weekCount - 1) * 7);
  const weeks: CalendarCell[][] = [];
  for (let w = 0; w < weekCount; w++) {
    const column: CalendarCell[] = [];
    for (let d = 0; d < 7; d++) {
      const date = shiftDay(first, w * 7 + d);
      const value = net.get(date) ?? 0;
      column.push({ date, net: value, level: levelOf(value, max), inRange: date <= today });
    }
    weeks.push(column);
  }
  return { weeks, max };
}
