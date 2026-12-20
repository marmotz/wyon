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

    it('removes every notice, errors included, after 30 seconds by default', () => {
      const notifier = TestBed.inject(Notifier);
      notifier.info('first');
      vi.advanceTimersByTime(1_000);
      notifier.error(new Error('boom'));
      vi.advanceTimersByTime(28_999);
      expect(notifier.notices()).toHaveLength(2);
      vi.advanceTimersByTime(1);
      expect(notifier.notices().map((n) => n.key)).toEqual(['error.unknown']);
      vi.advanceTimersByTime(1_000);
      expect(notifier.notices()).toEqual([]);
    });

    it('follows the chosen duration, 0 keeping the notice', () => {
      const notifier = TestBed.inject(Notifier);
      notifier.dismissAfterSeconds = 0;
      notifier.info('stays');
      notifier.dismissAfterSeconds = 5;
      notifier.info('goes');
      vi.advanceTimersByTime(3_600_000);
      expect(notifier.notices().map((n) => n.key)).toEqual(['stays']);
    });

    it('keeps the link given with an info notice', () => {
      const notifier = TestBed.inject(Notifier);
      notifier.info('k', undefined, { link: { labelKey: 'l', url: '/bible/sheets/x' } });
      expect(notifier.notices()[0]?.link).toEqual({ labelKey: 'l', url: '/bible/sheets/x' });
    });
  });
});
