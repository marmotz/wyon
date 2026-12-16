import { mkdtemp, readFile, readdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_RECENT_PROJECTS } from '@wyon/core';
import {
  createWindowStateStore,
  fitToDisplays,
  parseWindowStates,
  readWindowState,
  SAVE_DELAY_MS,
  serializeWindowStates,
  WindowStateTracker,
  WINDOW_STATE_FILE,
  type Rect,
  type TrackedEvent,
  type TrackedWindow,
  type WindowState,
  type WindowStateStore,
} from './window-state';

const state = (over: Partial<WindowState> = {}): WindowState => ({
  x: 80,
  y: 60,
  width: 1100,
  height: 760,
  maximized: false,
  fullScreen: false,
  ...over,
});

async function tempDir(): Promise<string> {
  return mkdtemp(join(tmpdir(), 'wyon-ws-'));
}

describe('parseWindowStates', () => {
  it('gives no state for a missing file or invalid JSON', () => {
    expect(parseWindowStates(undefined)).toEqual({ projects: {} });
    expect(parseWindowStates('{not json')).toEqual({ projects: {} });
    expect(parseWindowStates('42')).toEqual({ projects: {} });
    expect(parseWindowStates('null')).toEqual({ projects: {} });
  });

  it('drops non finite, non numeric or too small entries and ignores unknown keys', () => {
    const source = JSON.stringify({
      home: { ...state(), extra: 1 },
      other: state(),
      projects: {
        '/ok': state({ maximized: true }),
        '/nan': { ...state(), x: 'left' },
        '/null': { ...state(), width: null },
        '/small': state({ width: 399 }),
        '/short': state({ height: 299 }),
        '/array': [],
      },
    });
    const parsed = parseWindowStates(source);
    expect(parsed.home).toEqual(state());
    expect(Object.keys(parsed.projects)).toEqual(['/ok']);
    expect(parsed.projects['/ok']?.maximized).toBe(true);
  });

  it('treats non boolean flags as false and a bad projects section as empty', () => {
    const parsed = parseWindowStates(JSON.stringify({ home: { ...state(), maximized: 'yes' }, projects: [] }));
    expect(parsed.home?.maximized).toBe(false);
    expect(parsed.projects).toEqual({});
  });

  it('round-trips through serializeWindowStates', () => {
    const states = { home: state(), projects: { '/a': state({ fullScreen: true }) } };
    expect(parseWindowStates(serializeWindowStates(states))).toEqual(states);
  });
});

describe('window state store', () => {
  it('starts empty when the file is absent or corrupted', async () => {
    const dir = await tempDir();
    expect(createWindowStateStore(dir).get('home')).toBeUndefined();
    await writeFile(join(dir, WINDOW_STATE_FILE), 'garbage');
    expect(createWindowStateStore(dir).get('home')).toBeUndefined();
  });

  it('saves asynchronously and reads back in a new store', async () => {
    const dir = await tempDir();
    const store = createWindowStateStore(dir);
    await store.set('home', state());
    await store.set('/book', state({ maximized: true }));
    expect(store.get('/book')?.maximized).toBe(true);

    const again = createWindowStateStore(dir);
    expect(again.get('home')).toEqual(state());
    expect(again.get('/book')).toEqual(state({ maximized: true }));
    expect(again.get('/unknown')).toBeUndefined();
  });

  it('saves synchronously and leaves no temporary file', async () => {
    const dir = await tempDir();
    createWindowStateStore(dir).setSync('/book', state({ x: 5 }));
    expect(createWindowStateStore(dir).get('/book')?.x).toBe(5);
    expect(await readdir(dir)).toEqual([WINDOW_STATE_FILE]);
    expect(JSON.parse(await readFile(join(dir, WINDOW_STATE_FILE), 'utf8')).projects['/book'].x).toBe(5);
  });

  it('creates the data folder when it does not exist', async () => {
    const dir = join(await tempDir(), 'missing', 'deeper');
    createWindowStateStore(dir).setSync('home', state());
    expect(createWindowStateStore(dir).get('home')).toEqual(state());
  });

  it('keeps home plus the most recently saved projects only', async () => {
    const dir = await tempDir();
    const store = createWindowStateStore(dir);
    store.setSync('home', state());
    for (let i = 0; i < MAX_RECENT_PROJECTS + 2; i++) {
      store.setSync(`/p${i}`, state({ x: i }));
    }
    expect(store.get('home')).toBeDefined();
    expect(store.get('/p0')).toBeUndefined();
    expect(store.get('/p1')).toBeUndefined();
    expect(store.get('/p2')).toBeDefined();
    const saved = parseWindowStates(await readFile(join(dir, WINDOW_STATE_FILE), 'utf8'));
    expect(Object.keys(saved.projects)).toHaveLength(MAX_RECENT_PROJECTS);
  });

  it('reinserts a project on every save so it counts as recent', async () => {
    const dir = await tempDir();
    const store = createWindowStateStore(dir);
    for (let i = 0; i < MAX_RECENT_PROJECTS; i++) {
      store.setSync(`/p${i}`, state());
    }
    store.setSync('/p0', state({ x: 1 })); // /p0 is now the most recent
    store.setSync('/new', state());
    expect(store.get('/p0')?.x).toBe(1);
    expect(store.get('/p1')).toBeUndefined();
  });

  it('keeps writes ordered when several are queued', async () => {
    const dir = await tempDir();
    const store = createWindowStateStore(dir);
    await Promise.all([store.set('home', state({ x: 1 })), store.set('home', state({ x: 2 })), store.set('home', state({ x: 3 }))]);
    expect(createWindowStateStore(dir).get('home')?.x).toBe(3);
  });
});

describe('fitToDisplays', () => {
  const primary: Rect = { x: 0, y: 0, width: 1920, height: 1080 };
  const second: Rect = { x: 1920, y: 0, width: 1280, height: 1024 };

  it('keeps a window that is on a connected display', () => {
    expect(fitToDisplays(state({ x: 2000, y: 100 }), [primary, second], primary)).toEqual(state({ x: 2000, y: 100 }));
  });

  it('keeps the flags', () => {
    const fitted = fitToDisplays(state({ maximized: true, fullScreen: true }), [primary], primary);
    expect(fitted.maximized).toBe(true);
    expect(fitted.fullScreen).toBe(true);
  });

  it('recenters on the primary display when its display is gone', () => {
    const fitted = fitToDisplays(state({ x: 2000, y: 100, width: 1000, height: 600 }), [primary], primary);
    expect(fitted).toEqual(state({ x: 460, y: 240, width: 1000, height: 600 }));
  });

  it('shrinks to the primary display when recentering a window that is too large', () => {
    const fitted = fitToDisplays(state({ x: 5000, y: 0, width: 3000, height: 2000 }), [primary], primary);
    expect(fitted).toMatchObject({ x: 0, y: 0, width: 1920, height: 1080 });
  });

  it('moves and shrinks a window that overflows a smaller resolution', () => {
    const small: Rect = { x: 0, y: 0, width: 1280, height: 720 };
    const fitted = fitToDisplays(state({ x: 900, y: 500, width: 800, height: 600 }), [small], small);
    expect(fitted).toMatchObject({ x: 480, y: 120, width: 800, height: 600 });
    const huge = fitToDisplays(state({ x: 100, y: 100, width: 3000, height: 2000 }), [small], small);
    expect(huge).toMatchObject({ x: 0, y: 0, width: 1280, height: 720 });
  });

  it('fits into the display it overlaps the most, respecting its offset', () => {
    const fitted = fitToDisplays(state({ x: 1800, y: 900, width: 1000, height: 400 }), [primary, second], primary);
    expect(fitted.x).toBe(1920);
    expect(fitted.y).toBe(624);
  });

  it('gives the default size centered on the primary display without a state', () => {
    expect(fitToDisplays(undefined, [primary], primary)).toEqual(state({ x: 410, y: 160 }));
  });

  it('rejects invalid or too small states', () => {
    const centered = state({ x: 410, y: 160 });
    expect(fitToDisplays(state({ x: Number.NaN }), [primary], primary)).toEqual(centered);
    expect(fitToDisplays(state({ width: Infinity }), [primary], primary)).toEqual(centered);
    expect(fitToDisplays(state({ width: 100, height: 100, maximized: true }), [primary], primary)).toEqual(centered);
  });

  it('centers inside a primary display that is not at the origin', () => {
    const offset: Rect = { x: 100, y: 50, width: 1600, height: 900 };
    expect(fitToDisplays(undefined, [offset], offset)).toEqual(state({ x: 350, y: 120 }));
  });
});

class FakeWindow implements TrackedWindow {
  normal: Rect = { x: 10, y: 20, width: 1000, height: 700 };
  maximized = false;
  fullScreen = false;
  private readonly listeners = new Map<TrackedEvent, (() => void)[]>();

  calls: string[] = [];

  getNormalBounds(): Rect {
    return { ...this.normal };
  }
  setBounds(bounds: Rect): void {
    this.calls.push(`setBounds ${bounds.x},${bounds.y},${bounds.width},${bounds.height}`);
    this.normal = { ...bounds };
  }
  maximize(): void {
    this.calls.push('maximize');
    this.maximized = true;
  }
  unmaximize(): void {
    this.calls.push('unmaximize');
    this.maximized = false;
  }
  setFullScreen(flag: boolean): void {
    this.calls.push(`setFullScreen ${flag}`);
    this.fullScreen = flag;
  }
  isMaximized(): boolean {
    return this.maximized;
  }
  isFullScreen(): boolean {
    return this.fullScreen;
  }
  on(event: TrackedEvent, listener: () => void): this {
    this.listeners.set(event, [...(this.listeners.get(event) ?? []), listener]);
    return this;
  }
  emit(event: TrackedEvent): void {
    for (const listener of this.listeners.get(event) ?? []) listener();
  }
}

function fakeStore(): WindowStateStore & { sets: [string, WindowState][]; syncs: [string, WindowState][] } {
  const sets: [string, WindowState][] = [];
  const syncs: [string, WindowState][] = [];
  return {
    sets,
    syncs,
    get: () => undefined,
    set: (key, value) => {
      sets.push([key, value]);
      return Promise.resolve();
    },
    setSync: (key, value) => {
      syncs.push([key, value]);
    },
  };
}

describe('WindowStateTracker', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('reads the normal bounds, not the current ones, when maximized', () => {
    const window = new FakeWindow();
    window.maximized = true;
    expect(readWindowState(window)).toEqual({ x: 10, y: 20, width: 1000, height: 700, maximized: true, fullScreen: false });
  });

  it('saves once, after a pause, for a burst of resize and move events', () => {
    const window = new FakeWindow();
    const store = fakeStore();
    new WindowStateTracker(window, store);
    window.emit('resize');
    vi.advanceTimersByTime(SAVE_DELAY_MS - 1);
    window.emit('move');
    vi.advanceTimersByTime(SAVE_DELAY_MS - 1);
    expect(store.sets).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(store.sets).toEqual([['home', readWindowState(window)]]);
    vi.advanceTimersByTime(SAVE_DELAY_MS * 5);
    expect(store.sets).toHaveLength(1);
  });

  it.each(['maximize', 'unmaximize', 'enter-full-screen', 'leave-full-screen'] as const)(
    'saves at once on %s and drops a pending save',
    (event) => {
      const window = new FakeWindow();
      const store = fakeStore();
      new WindowStateTracker(window, store);
      window.emit('resize');
      window.maximized = event === 'maximize';
      window.emit(event);
      expect(store.sets).toEqual([['home', readWindowState(window)]]);
      vi.advanceTimersByTime(SAVE_DELAY_MS * 2);
      expect(store.sets).toHaveLength(1);
    },
  );

  it('writes synchronously on close and cancels the pending save', () => {
    const window = new FakeWindow();
    const store = fakeStore();
    new WindowStateTracker(window, store);
    window.emit('move');
    window.normal = { x: 5, y: 6, width: 900, height: 600 };
    window.emit('close');
    expect(store.syncs).toEqual([['home', { x: 5, y: 6, width: 900, height: 600, maximized: false, fullScreen: false }]]);
    vi.advanceTimersByTime(SAVE_DELAY_MS * 2);
    expect(store.sets).toEqual([]);
  });

  it('saves under the key it was given', () => {
    const window = new FakeWindow();
    const store = fakeStore();
    new WindowStateTracker(window, store, '/books/novel');
    window.emit('close');
    expect(store.syncs[0]?.[0]).toBe('/books/novel');
  });

  it('keeps trackers of different windows independent', () => {
    const a = new FakeWindow();
    const b = new FakeWindow();
    const store = fakeStore();
    new WindowStateTracker(a, store, 'a');
    new WindowStateTracker(b, store, 'b');
    a.emit('close');
    expect(store.syncs.map(([key]) => key)).toEqual(['a']);
  });

  it('saves at once with save() and drops a pending save', () => {
    const window = new FakeWindow();
    const store = fakeStore();
    const tracker = new WindowStateTracker(window, store);
    window.emit('resize');
    tracker.save();
    expect(store.sets).toEqual([['home', readWindowState(window)]]);
    vi.advanceTimersByTime(SAVE_DELAY_MS * 2);
    expect(store.sets).toHaveLength(1);
  });

  it('saves under the new key after setKey, and a pending save is dropped', () => {
    const window = new FakeWindow();
    const store = fakeStore();
    const tracker = new WindowStateTracker(window, store);
    window.emit('move');
    tracker.setKey('/books/novel');
    vi.advanceTimersByTime(SAVE_DELAY_MS * 2);
    expect(store.sets).toEqual([]);
    window.emit('close');
    expect(store.syncs.map(([key]) => key)).toEqual(['/books/novel']);
  });

  it('applies a state: leaves full screen and maximized, sets the bounds, then re-enters them', () => {
    const window = new FakeWindow();
    window.maximized = true;
    const tracker = new WindowStateTracker(window, fakeStore());
    tracker.apply({ x: 1, y: 2, width: 800, height: 600, maximized: true, fullScreen: true });
    expect(window.calls).toEqual(['setFullScreen false', 'unmaximize', 'setBounds 1,2,800,600', 'maximize', 'setFullScreen true']);
  });

  it('applies a plain state without maximizing or full screen', () => {
    const window = new FakeWindow();
    const tracker = new WindowStateTracker(window, fakeStore());
    tracker.apply({ x: 1, y: 2, width: 800, height: 600, maximized: false, fullScreen: false });
    expect(window.calls).toEqual(['setFullScreen false', 'unmaximize', 'setBounds 1,2,800,600']);
    expect(readWindowState(window)).toEqual({ x: 1, y: 2, width: 800, height: 600, maximized: false, fullScreen: false });
  });
});
