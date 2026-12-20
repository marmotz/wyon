import { describe, expect, it } from 'vitest';
import { EMPTY_PROGRESS, applyGoalsPatch, computeStreak, dailyTarget, goalState, logWords, parseProgress, serializeProgress } from './progress';

describe('progress file', () => {
  it('is empty and writes nothing for a project without goals or days', () => {
    expect(serializeProgress(EMPTY_PROGRESS)).toBe('');
    expect(parseProgress('')).toEqual(EMPTY_PROGRESS);
  });

  it('round-trips deterministically, days in date order, unknown keys kept', () => {
    const source = 'future: yes\ngoals:\n  daily: 500\n  project:\n    words: 80000\n    date: 2027-06-01\n  texts:\n    a: 100\n    b: 200\ndisplay:\n  counter: true\n  streak: false\ndays:\n  2026-12-14:\n    added: 10\n    removed: 2\n  2026-12-15:\n    added: 5\n    removed: 0\n';
    const file = parseProgress(source);
    expect(file.goals).toMatchObject({ daily: 500, project: { words: 80000, date: '2027-06-01' }, texts: { a: 100, b: 200 } });
    expect(file.display).toEqual({ counter: true, streak: false });
    expect(file.extra).toEqual({ future: 'yes' });
    expect(serializeProgress(parseProgress(serializeProgress(file)))).toBe(serializeProgress(file));
    expect(serializeProgress(file).indexOf('2026-12-14')).toBeLessThan(serializeProgress(file).indexOf('2026-12-15'));
  });

  it('reads tolerantly: bad values are dropped, a broken file is empty', () => {
    expect(parseProgress(': [')).toEqual(EMPTY_PROGRESS);
    const file = parseProgress('goals:\n  daily: -3\n  session: many\n  project: { words: 0 }\n  texts: { a: 5, b: x }\ndays:\n  soon: { added: 1 }\n  2026-02-30: { added: 1 }\n  2026-12-15: { added: 3, removed: -1 }\n');
    expect(file.goals).toEqual({ texts: { a: 5 }, sections: {} });
    expect(file.days).toEqual({ '2026-12-15': { added: 3, removed: 0 } });
  });

  it('applies goal changes, refusing bad ones', () => {
    const file = applyGoalsPatch(EMPTY_PROGRESS, { daily: 300, project: { words: 1000 }, texts: { a: 5 }, sections: { s: 50 }, display: { counter: false } });
    expect(file.goals).toEqual({ daily: 300, project: { words: 1000 }, texts: { a: 5 }, sections: { s: 50 } });
    expect(file.display.counter).toBe(false);
    const removed = applyGoalsPatch(file, { daily: null, project: null, texts: { a: null } });
    expect(removed.goals).toEqual({ texts: {}, sections: { s: 50 } });
    expect(() => applyGoalsPatch(file, { daily: 1.5 })).toThrow(/whole number/);
    expect(() => applyGoalsPatch(file, { texts: { a: 0 } })).toThrow(/whole number/);
    expect(() => applyGoalsPatch(file, { project: { words: 10, date: '2027-13-01' } })).toThrow(/YYYY-MM-DD/);
  });

  it('logs the net words of a change', () => {
    let file = logWords(EMPTY_PROGRESS, '2026-12-15', 10, 15);
    file = logWords(file, '2026-12-15', 15, 12);
    expect(file.days['2026-12-15']).toEqual({ added: 5, removed: 3 });
    expect(logWords(file, '2026-12-15', 4, 4)).toBe(file);
  });
});

describe('streak and goals', () => {
  const days = (...list: string[]) => Object.fromEntries(list.map((d) => [d, { added: 1, removed: 0 }]));

  it('counts consecutive days across month and year ends', () => {
    expect(computeStreak(days('2026-12-30', '2026-12-31', '2027-01-01'), '2027-01-01')).toEqual({ current: 3, longest: 3, wroteToday: true });
  });

  it('a day with only deletions does not count as writing', () => {
    expect(computeStreak({ '2026-12-15': { added: 0, removed: 9 } }, '2026-12-15')).toEqual({ current: 0, longest: 0, wroteToday: false });
  });

  it('goal state never goes negative', () => {
    expect(goalState(undefined, 5)).toBeUndefined();
    expect(goalState(10, 4)).toEqual({ target: 10, done: 4, remaining: 6 });
    expect(goalState(10, 40)).toEqual({ target: 10, done: 40, remaining: 0 });
  });
});

describe('dailyTarget', () => {
  const project = { words: 1000, date: '2026-12-24' };

  it('shares what was left this morning between the days up to the date included', () => {
    expect(dailyTarget(project, 500, '2026-12-20')).toBe(100);
    expect(dailyTarget(project, 999, '2026-12-20')).toBe(1);
    expect(dailyTarget(project, 0, '2026-12-24')).toBe(1000);
  });

  it('gives nothing without a date, past the date or once the goal is met', () => {
    expect(dailyTarget({ words: 1000 }, 0, '2026-12-20')).toBeUndefined();
    expect(dailyTarget(project, 0, '2026-12-25')).toBeUndefined();
    expect(dailyTarget(project, 1000, '2026-12-20')).toBeUndefined();
  });
});
