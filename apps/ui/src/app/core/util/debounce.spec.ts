import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { debounced } from './debounce';

describe('debounced', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('runs once with the last arguments after the delay', () => {
    const fn = vi.fn();
    const d = debounced(fn, 100);
    d.call(1);
    d.call(2);
    expect(d.pending).toBe(true);
    vi.advanceTimersByTime(99);
    expect(fn).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(fn).toHaveBeenCalledExactlyOnceWith(2);
    expect(d.pending).toBe(false);
  });

  it('flush runs the pending call at once, and only once', () => {
    const fn = vi.fn();
    const d = debounced(fn, 100);
    d.call('a');
    d.flush();
    d.flush();
    vi.advanceTimersByTime(500);
    expect(fn).toHaveBeenCalledExactlyOnceWith('a');
  });

  it('cancel drops the pending call', () => {
    const fn = vi.fn();
    const d = debounced(fn, 100);
    d.call();
    d.cancel();
    vi.advanceTimersByTime(500);
    expect(fn).not.toHaveBeenCalled();
  });
});
