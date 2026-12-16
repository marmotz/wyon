import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { mkdir, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { MAX_RECENT_PROJECTS } from '@wyon/core';

/** Key of the start screen (no project open) in the store. */
export const HOME_KEY = 'home';

/** Name of the file kept in the application data folder. */
export const WINDOW_STATE_FILE = 'window-state.json';

/** Size used when nothing usable was remembered. */
export const DEFAULT_WINDOW_SIZE = { width: 1100, height: 760 } as const;

/** Smallest size a remembered window may have; anything smaller is treated as corrupted. */
export const MIN_WINDOW_SIZE = { width: 400, height: 300 } as const;

/** Bounds of a rectangle on the desktop (a window or the work area of a display). */
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A remembered window: the bounds of its normal state, plus the maximized and full screen flags. */
export interface WindowState extends Rect {
  maximized: boolean;
  fullScreen: boolean;
}

/** The content of the state file: the start screen and one entry per project folder. */
export interface WindowStates {
  home?: WindowState;
  projects: Record<string, WindowState>;
}

function finite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/** A well formed state, or `undefined` for a missing, malformed or too small one. */
function parseState(value: unknown): WindowState | undefined {
  if (typeof value !== 'object' || value === null) {
    return undefined;
  }
  const { x, y, width, height, maximized, fullScreen } = value as Record<string, unknown>;
  if (!finite(x) || !finite(y) || !finite(width) || !finite(height)) {
    return undefined;
  }
  if (width < MIN_WINDOW_SIZE.width || height < MIN_WINDOW_SIZE.height) {
    return undefined;
  }
  return { x, y, width, height, maximized: maximized === true, fullScreen: fullScreen === true };
}

/**
 * Reads the state file. Never throws: a missing file, invalid JSON or an unusable entry gives no state
 * (the caller then falls back to the default window); unknown keys are ignored.
 */
export function parseWindowStates(source: string | undefined): WindowStates {
  const states: WindowStates = { projects: {} };
  if (source === undefined) {
    return states;
  }
  let data: unknown;
  try {
    data = JSON.parse(source);
  } catch {
    return states;
  }
  if (typeof data !== 'object' || data === null) {
    return states;
  }
  const { home, projects } = data as Record<string, unknown>;
  states.home = parseState(home);
  if (typeof projects === 'object' && projects !== null && !Array.isArray(projects)) {
    for (const [folder, value] of Object.entries(projects)) {
      const state = parseState(value);
      if (state) {
        states.projects[folder] = state;
      }
    }
  }
  return states;
}

/** Writes the `{ home, projects }` format, in insertion order (oldest project first). */
export function serializeWindowStates(states: WindowStates): string {
  const out: Record<string, unknown> = {};
  if (states.home) {
    out['home'] = states.home;
  }
  out['projects'] = states.projects;
  return JSON.stringify(out, null, 2) + '\n';
}

/** Remembers the window state of the start screen and of the most recent projects. */
export interface WindowStateStore {
  get(key: string): WindowState | undefined;
  /** Saves without blocking; writes are queued so they never overlap. */
  set(key: string, state: WindowState): Promise<void>;
  /** Saves and returns once the file is on the disk; for the last write before the application quits. */
  setSync(key: string, state: WindowState): void;
}

/** Keeps `key` last (most recent) and drops the oldest projects beyond the limit. */
function remember(states: WindowStates, key: string, state: WindowState): void {
  if (key === HOME_KEY) {
    states.home = state;
    return;
  }
  delete states.projects[key];
  states.projects[key] = state;
  const folders = Object.keys(states.projects);
  for (const folder of folders.slice(0, Math.max(0, folders.length - MAX_RECENT_PROJECTS))) {
    delete states.projects[folder];
  }
}

/** The store of `window-state.json` in `dir` (the application data folder). */
export function createWindowStateStore(dir: string): WindowStateStore {
  const file = join(dir, WINDOW_STATE_FILE);
  const temp = `${file}.tmp`;

  let source: string | undefined;
  try {
    source = readFileSync(file, 'utf8');
  } catch {
    source = undefined;
  }
  const states = parseWindowStates(source);
  let queue: Promise<void> = Promise.resolve();

  return {
    get(key) {
      return key === HOME_KEY ? states.home : states.projects[key];
    },
    set(key, state) {
      remember(states, key, state);
      const content = serializeWindowStates(states);
      queue = queue
        .then(async () => {
          await mkdir(dir, { recursive: true });
          await writeFile(temp, content);
          await rename(temp, file);
        })
        .catch(() => undefined); // a failed save must never break the window
      return queue;
    },
    setSync(key, state) {
      remember(states, key, state);
      mkdirSync(dir, { recursive: true });
      writeFileSync(temp, serializeWindowStates(states));
      renameSync(temp, file);
    },
  };
}

function intersection(a: Rect, b: Rect): number {
  const width = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const height = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return width > 0 && height > 0 ? width * height : 0;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/**
 * Makes a remembered state fit the displays currently connected.
 * - no usable state: the default size, centered on the primary display;
 * - the window no longer meets any display: reduced if needed and centered on the primary display;
 * - otherwise: reduced if needed and moved to sit entirely inside the display it overlaps the most.
 * The maximized and full screen flags are kept.
 */
export function fitToDisplays(
  state: WindowState | undefined,
  workAreas: readonly Rect[],
  primaryWorkArea: Rect,
): WindowState {
  const usable = state && parseState(state);
  const wanted = usable ?? {
    x: 0,
    y: 0,
    ...DEFAULT_WINDOW_SIZE,
    maximized: false,
    fullScreen: false,
  };

  let best: Rect | undefined;
  let bestArea = 0;
  if (usable) {
    for (const area of workAreas) {
      const overlap = intersection(wanted, area);
      if (overlap > bestArea) {
        best = area;
        bestArea = overlap;
      }
    }
  }

  const target = best ?? primaryWorkArea;
  const width = Math.min(wanted.width, target.width);
  const height = Math.min(wanted.height, target.height);
  if (!best) {
    return {
      ...wanted,
      x: Math.round(target.x + (target.width - width) / 2),
      y: Math.round(target.y + (target.height - height) / 2),
      width,
      height,
    };
  }
  return {
    ...wanted,
    x: clamp(wanted.x, target.x, target.x + target.width - width),
    y: clamp(wanted.y, target.y, target.y + target.height - height),
    width,
    height,
  };
}

/** Delay between the last move or resize and the save. */
export const SAVE_DELAY_MS = 400;

/** The part of a `BrowserWindow` the tracker needs (replaced by a fake in tests). */
export interface TrackedWindow {
  getNormalBounds(): Rect;
  isMaximized(): boolean;
  isFullScreen(): boolean;
  setBounds(bounds: Rect): void;
  maximize(): void;
  unmaximize(): void;
  setFullScreen(flag: boolean): void;
  on(event: TrackedEvent, listener: () => void): unknown;
}

export type TrackedEvent =
  | 'resize'
  | 'move'
  | 'maximize'
  | 'unmaximize'
  | 'enter-full-screen'
  | 'leave-full-screen'
  | 'close';

/** The state a window is in right now: the bounds of its normal state plus the two flags. */
export function readWindowState(window: TrackedWindow): WindowState {
  const { x, y, width, height } = window.getNormalBounds();
  return { x, y, width, height, maximized: window.isMaximized(), fullScreen: window.isFullScreen() };
}

/**
 * Remembers the state of one window under a key. One tracker per window, no shared state,
 * so a second window gets its own.
 */
export class WindowStateTracker {
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly window: TrackedWindow,
    private readonly store: WindowStateStore,
    private key: string = HOME_KEY,
  ) {
    for (const event of ['resize', 'move'] as const) {
      window.on(event, () => this.saveSoon());
    }
    for (const event of ['maximize', 'unmaximize', 'enter-full-screen', 'leave-full-screen'] as const) {
      window.on(event, () => this.save());
    }
    window.on('close', () => this.saveOnClose());
  }

  /** Saves after a pause, so a drag or a resize writes once. */
  private saveSoon(): void {
    this.cancel();
    this.timer = setTimeout(() => {
      this.timer = undefined;
      void this.store.set(this.key, readWindowState(this.window));
    }, SAVE_DELAY_MS);
  }

  /** Saves at once under the current key and drops a pending save. */
  save(): void {
    this.cancel();
    void this.store.set(this.key, readWindowState(this.window));
  }

  /** Changes the key the next saves go under (a project was opened or closed). Save first to keep the old one. */
  setKey(key: string): void {
    this.cancel();
    this.key = key;
  }

  /** Puts the window in a state: leaves full screen and maximized, sets the bounds, then re-enters them. */
  apply(state: WindowState): void {
    this.window.setFullScreen(false);
    this.window.unmaximize();
    this.window.setBounds({ x: state.x, y: state.y, width: state.width, height: state.height });
    if (state.maximized) this.window.maximize();
    if (state.fullScreen) this.window.setFullScreen(true);
  }

  /** The last write must be on the disk before the application quits. */
  private saveOnClose(): void {
    this.cancel();
    this.store.setSync(this.key, readWindowState(this.window));
  }

  private cancel(): void {
    if (this.timer !== undefined) {
      clearTimeout(this.timer);
      this.timer = undefined;
    }
  }
}
