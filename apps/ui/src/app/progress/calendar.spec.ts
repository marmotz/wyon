import { describe, expect, it } from 'vitest';
import { buildCalendar, shiftDay, weekdayOf } from './calendar';

const entry = (date: string, net: number) => ({ date, added: Math.max(net, 0), removed: Math.max(-net, 0), net });

describe('buildCalendar', () => {
  it('knows the weekday (Monday is 0) and shifts days across months', () => {
    expect(weekdayOf('2026-12-14')).toBe(0);
    expect(weekdayOf('2026-12-20')).toBe(6);
    expect(shiftDay('2026-12-31', 1)).toBe('2027-01-01');
    expect(shiftDay('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('builds whole weeks that end with the week of today', () => {
    const { weeks } = buildCalendar([], '2026-12-16', 4);
    expect(weeks).toHaveLength(4);
    expect(weeks.every((w) => w.length === 7)).toBe(true);
    expect(weeks[3]![0]!.date).toBe('2026-12-14');
    expect(weeks[0]![0]!.date).toBe('2026-11-23');
  });

  it('hides the days after today', () => {
    const { weeks } = buildCalendar([], '2026-12-16', 2);
    const last = weeks[1]!;
    expect(last.map((c) => c.inRange)).toEqual([true, true, true, false, false, false, false]);
  });

  it('levels the days against the best day of the period', () => {
    const grid = buildCalendar([entry('2026-12-14', 1000), entry('2026-12-15', 100), entry('2026-12-16', 600), entry('2026-12-10', -50)], '2026-12-16', 2);
    const byDate = new Map(grid.weeks.flat().map((c) => [c.date, c]));
    expect(grid.max).toBe(1000);
    expect(byDate.get('2026-12-14')?.level).toBe(4);
    expect(byDate.get('2026-12-15')?.level).toBe(1);
    expect(byDate.get('2026-12-16')?.level).toBe(3);
    // a day with more deleted than written counts as nothing
    expect(byDate.get('2026-12-10')?.level).toBe(0);
    expect(byDate.get('2026-12-11')?.level).toBe(0);
  });

  it('gives an empty period level 0 everywhere', () => {
    expect(buildCalendar([], '2026-12-16', 3).weeks.flat().every((c) => c.level === 0)).toBe(true);
  });
});
