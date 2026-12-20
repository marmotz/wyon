import { parse, stringify } from 'yaml';
import { parsePartialDate } from '../dates';
import { WyonError } from '../errors';

/** Readable file at the project root: goals, display choices and the writing log (progress.md). */
export const PROGRESS_FILE = 'progress.yaml';

export interface ProjectGoal {
  readonly words: number;
  /** `YYYY-MM-DD`, optional. */
  readonly date?: string;
}

export interface ProgressGoals {
  /** Words to write each day (net), as typed by the author; absent, it follows the project date. */
  readonly daily?: number;
  readonly project?: ProjectGoal;
  /** Target length by text id and by section id. */
  readonly texts: Readonly<Record<string, number>>;
  readonly sections: Readonly<Record<string, number>>;
}

/** Everything about progress is optional and can be hidden (progress.md, Principes). */
export interface ProgressDisplay {
  /** Word counter in the editor. */
  readonly counter: boolean;
  readonly streak: boolean;
}

/** What was written on one day. Net is `added - removed`. */
export interface DayLog {
  readonly added: number;
  readonly removed: number;
}

export interface ProgressFile {
  readonly goals: ProgressGoals;
  readonly display: ProgressDisplay;
  readonly days: Readonly<Record<string, DayLog>>;
  /** Unknown keys, written back untouched (T12). */
  readonly extra: Readonly<Record<string, unknown>>;
}

export const EMPTY_PROGRESS: ProgressFile = {
  goals: { texts: {}, sections: {} },
  display: { counter: true, streak: true },
  days: {},
  extra: {},
};

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export function isDay(value: string): boolean {
  return DAY.test(value) && parsePartialDate(value) !== null;
}

const count = (v: unknown): number | undefined => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : undefined);
const record = (v: unknown): Record<string, unknown> => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

function targets(v: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [id, value] of Object.entries(record(v))) {
    const n = count(value);
    if (n !== undefined && n > 0) out[id] = n;
  }
  return out;
}

/** Tolerant reading: anything unusable is ignored, a damaged file gives the empty progress. */
export function parseProgress(source: string): ProgressFile {
  let data: unknown;
  try {
    data = parse(source);
  } catch {
    return EMPTY_PROGRESS;
  }
  const { goals, display, days, ...extra } = record(data);
  const g = record(goals);
  const project = record(g['project']);
  const projectWords = count(project['words']);
  const projectDate = typeof project['date'] === 'string' && isDay(project['date']) ? project['date'] : undefined;
  const daily = count(g['daily']);
  const d = record(display);
  const log: Record<string, DayLog> = {};
  for (const [day, value] of Object.entries(record(days))) {
    const entry = record(value);
    const added = count(entry['added']) ?? 0;
    const removed = count(entry['removed']) ?? 0;
    if (isDay(day) && (added > 0 || removed > 0)) log[day] = { added, removed };
  }
  return {
    goals: {
      ...(daily ? { daily } : {}),
      ...(projectWords ? { project: { words: projectWords, ...(projectDate ? { date: projectDate } : {}) } } : {}),
      texts: targets(g['texts']),
      sections: targets(g['sections']),
    },
    display: { counter: d['counter'] !== false, streak: d['streak'] !== false },
    days: log,
    extra,
  };
}

/** Deterministic: days in date order, nothing written for an empty section (T40). */
export function serializeProgress(file: ProgressFile): string {
  const sorted = (r: Readonly<Record<string, unknown>>): Record<string, unknown> =>
    Object.fromEntries(Object.entries(r).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
  const goals: Record<string, unknown> = {};
  if (file.goals.daily) goals['daily'] = file.goals.daily;
  if (file.goals.project) goals['project'] = { words: file.goals.project.words, ...(file.goals.project.date ? { date: file.goals.project.date } : {}) };
  if (Object.keys(file.goals.texts).length > 0) goals['texts'] = sorted(file.goals.texts);
  if (Object.keys(file.goals.sections).length > 0) goals['sections'] = sorted(file.goals.sections);
  const out: Record<string, unknown> = { ...file.extra };
  if (Object.keys(goals).length > 0) out['goals'] = goals;
  if (!file.display.counter || !file.display.streak) {
    out['display'] = { counter: file.display.counter, streak: file.display.streak };
  }
  if (Object.keys(file.days).length > 0) out['days'] = sorted(file.days);
  return Object.keys(out).length === 0 ? '' : stringify(out, { lineWidth: 0 });
}

// ---------- changes ----------

export interface GoalsPatch {
  /** Null removes the goal. */
  readonly daily?: number | null;
  readonly project?: { readonly words: number; readonly date?: string | null } | null;
  /** By text id; a null value removes that goal. */
  readonly texts?: Readonly<Record<string, number | null>>;
  readonly sections?: Readonly<Record<string, number | null>>;
  readonly display?: Partial<ProgressDisplay>;
}

function need(value: unknown, what: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0) {
    throw new WyonError('invalid', `${what} must be a positive whole number of words`);
  }
  return value;
}

function patchTargets(current: Readonly<Record<string, number>>, patch: Readonly<Record<string, number | null>> | undefined, what: string): Record<string, number> {
  const next = { ...current };
  for (const [id, value] of Object.entries(patch ?? {})) {
    if (value === null) delete next[id];
    else next[id] = need(value, what);
  }
  return next;
}

export function applyGoalsPatch(file: ProgressFile, patch: GoalsPatch): ProgressFile {
  let goals: ProgressGoals = file.goals;
  if (patch.daily !== undefined) {
    const { daily: _dropped, ...rest } = goals;
    goals = patch.daily === null ? rest : { ...rest, daily: need(patch.daily, 'daily') };
  }
  if (patch.project !== undefined) {
    const { project: _dropped, ...rest } = goals;
    if (patch.project === null) {
      goals = rest;
    } else {
      const date = patch.project.date;
      if (typeof date === 'string' && !isDay(date)) throw new WyonError('invalid', 'the project date must be YYYY-MM-DD');
      goals = { ...rest, project: { words: need(patch.project.words, 'project'), ...(typeof date === 'string' ? { date } : {}) } };
    }
  }
  goals = {
    ...goals,
    texts: patchTargets(goals.texts, patch.texts, 'a text goal'),
    sections: patchTargets(goals.sections, patch.sections, 'a section goal'),
  };
  return { ...file, goals, display: { ...file.display, ...patch.display } };
}

/** Adds the words written by one change of a text to the day's log. Net of deletions (progress.md). */
export function logWords(file: ProgressFile, day: string, before: number, after: number): ProgressFile {
  const delta = after - before;
  if (delta === 0) return file;
  const current = file.days[day] ?? { added: 0, removed: 0 };
  const next = delta > 0 ? { added: current.added + delta, removed: current.removed } : { added: current.added, removed: current.removed - delta };
  return { ...file, days: { ...file.days, [day]: next } };
}

// ---------- reading ----------

export interface DayEntry extends DayLog {
  readonly date: string;
  readonly net: number;
}

export function dayEntry(date: string, log: DayLog | undefined): DayEntry {
  const l = log ?? { added: 0, removed: 0 };
  return { date, added: l.added, removed: l.removed, net: l.added - l.removed };
}

function shift(day: string, delta: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

export interface Streak {
  /** Consecutive days with writing, up to today (or yesterday: the day is not over). */
  readonly current: number;
  readonly longest: number;
  readonly wroteToday: boolean;
}

export function computeStreak(days: Readonly<Record<string, DayLog>>, today: string): Streak {
  const wrote = (day: string): boolean => (days[day]?.added ?? 0) > 0;
  const wroteToday = wrote(today);
  let current = 0;
  for (let day = wroteToday ? today : shift(today, -1); wrote(day); day = shift(day, -1)) current++;
  let longest = 0;
  let run = 0;
  let previous: string | null = null;
  for (const day of Object.keys(days).filter(wrote).sort()) {
    run = previous !== null && shift(previous, 1) === day ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = day;
  }
  return { current, longest: Math.max(longest, current), wroteToday };
}

/** A goal and where the author stands. No penalty (progress.md): `remaining` is simply 0 once reached. */
export interface GoalState {
  readonly target: number;
  readonly done: number;
  readonly remaining: number;
}

export function goalState(target: number | undefined, done: number): GoalState | undefined {
  return target === undefined ? undefined : { target, done, remaining: Math.max(0, target - done) };
}

/**
 * Words to write each day to reach the project goal on its date: what was left this morning, shared between the
 * days up to and including the date. Undefined once the date is past or the goal was already met this morning.
 */
export function dailyTarget(project: ProjectGoal, doneThisMorning: number, today: string): number | undefined {
  if (!project.date || project.date < today) return undefined;
  const days = (Date.parse(`${project.date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000 + 1;
  const left = project.words - doneThisMorning;
  return left > 0 ? Math.ceil(left / days) : undefined;
}
