import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { AppSettingsService } from '../core/settings/app-settings.service';
import { setupHarness } from '../../testing/harness';
import { buildRoutes } from '../app.routes';
import { SPACES } from '../spaces';
import { Router } from '@angular/router';
import { CHANGELOG_JOURNAL, ChangelogState, compareVersions } from './changelog-state';
import type { ChangelogVersion } from './journal.generated';

const version = (v: string): ChangelogVersion => ({ version: v, date: '2026-01-01', entries: [] });
const JOURNAL = [version('0.10.0'), version('0.9.0'), version('0.2.0')];

async function start(seen?: string, show = true, journal = JOURNAL) {
  const h = await setupHarness({ routes: buildRoutes(SPACES), providers: [{ provide: CHANGELOG_JOURNAL, useValue: journal }] });
  const settings = TestBed.inject(AppSettingsService);
  await settings.update({ showChangelog: show, ...(seen ? { changelogSeen: seen } : {}) });
  const state = TestBed.inject(ChangelogState);
  await state.check();
  return { ...h, state, settings };
}

describe('ChangelogState', () => {
  it('compares versions number by number', () => {
    expect(compareVersions('0.9.0', '0.10.0')).toBeLessThan(0);
    expect(compareVersions('1.0.0', '1.0.0')).toBe(0);
    expect(compareVersions('soon', '1.0.0')).toBeNaN();
  });

  it('records the current version on a first launch and opens nothing', async () => {
    const { state, settings } = await start();
    expect(settings.settings().changelogSeen).toBe('0.10.0');
    expect(state.takePending()).toBe(false);
  });

  it('opens the page once after an update, with the unseen versions', async () => {
    const { state, settings } = await start('0.2.0');
    expect(settings.settings().changelogSeen).toBe('0.10.0');
    expect(state.unseen()).toEqual(['0.10.0', '0.9.0']);
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/');
    expect(router.url).toBe('/changelog');
    await router.navigateByUrl('/');
    expect(router.url).toBe('/welcome');
  });

  it('only records the version when the page is turned off', async () => {
    const { state, settings } = await start('0.2.0', false);
    expect(settings.settings().changelogSeen).toBe('0.10.0');
    expect(state.takePending()).toBe(false);
  });

  it.each(['0.10.0', '1.0.0'])('does nothing when %s was already seen', async (seen) => {
    const { state, settings } = await start(seen);
    expect(settings.settings().changelogSeen).toBe(seen);
    expect(state.takePending()).toBe(false);
  });

  it('does nothing without any release', async () => {
    const { settings } = await start(undefined, true, []);
    expect(settings.settings().changelogSeen).toBeUndefined();
  });
});
