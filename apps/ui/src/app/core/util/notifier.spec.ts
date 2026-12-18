import { TestBed } from '@angular/core/testing';
import { WyonError } from '@wyon/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Notifier } from './notifier';

describe('Notifier', () => {
  it('turns a core error into a translated notice with the raw detail', () => {
    const notifier = TestBed.inject(Notifier);
    notifier.error(new WyonError('not-found', 'no sheet x'));
    expect(notifier.notices()).toMatchObject([{ kind: 'error', key: 'error.not-found', detail: 'no sheet x' }]);
  });

  it('uses the unknown key for anything else', () => {
    const notifier = TestBed.inject(Notifier);
    notifier.error(new Error('boom'));
    expect(notifier.notices()[0]?.key).toBe('error.unknown');
  });

  it('attempt returns the value, or undefined after pushing a notice', async () => {
    const notifier = TestBed.inject(Notifier);
    expect(await notifier.attempt(async () => 42)).toBe(42);
    expect(await notifier.attempt(async () => Promise.reject(new Error('x')))).toBeUndefined();
    expect(notifier.notices()).toHaveLength(1);
  });

  it('dismisses a notice and keeps at most five', () => {
    const notifier = TestBed.inject(Notifier);
    for (let i = 0; i < 8; i++) notifier.info('k');
    expect(notifier.notices()).toHaveLength(5);
    const id = notifier.notices()[0]!.id;
    notifier.dismiss(id);
    expect(notifier.notices().some((n) => n.id === id)).toBe(false);
    notifier.clear();
    expect(notifier.notices()).toEqual([]);
  });

  describe('auto dismiss and link', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it('removes a notice by itself after the delay, and only that one', () => {
      const notifier = TestBed.inject(Notifier);
      notifier.info('stays');
      notifier.info('goes', undefined, { autoDismissMs: 10_000 });
      vi.advanceTimersByTime(9_999);
      expect(notifier.notices().map((n) => n.key)).toEqual(['stays', 'goes']);
      vi.advanceTimersByTime(1);
      expect(notifier.notices().map((n) => n.key)).toEqual(['stays']);
    });

    it('keeps the link given with an info notice', () => {
      const notifier = TestBed.inject(Notifier);
      notifier.info('k', undefined, { link: { labelKey: 'l', url: '/bible/sheets/x' } });
      expect(notifier.notices()[0]?.link).toEqual({ labelKey: 'l', url: '/bible/sheets/x' });
    });
  });
});
