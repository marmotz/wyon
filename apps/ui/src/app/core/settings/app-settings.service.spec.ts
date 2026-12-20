import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { setupHarness } from '../../../testing/harness';
import { CommandRegistry } from '../commands/command-registry';
import { Notifier } from '../util/notifier';
import { AppSettingsService } from './app-settings.service';

describe('AppSettingsService', () => {
  it('loads the settings and pushes the shortcut overrides to the registry', async () => {
    const { api } = await setupHarness();
    await api.updateSettings({ shortcuts: { 'palette.open': 'Mod+P' } });
    const service = TestBed.inject(AppSettingsService);
    await service.load();
    expect(TestBed.inject(CommandRegistry).shortcutOverrides()).toEqual({ 'palette.open': 'Mod+P' });
  });

  it('updates a setting', async () => {
    await setupHarness();
    const service = TestBed.inject(AppSettingsService);
    expect(await service.update({ versionsKept: 5 })).toBe(true);
    expect(service.settings().versionsKept).toBe(5);
  });

  it('gives the message duration to the notifier', async () => {
    await setupHarness();
    const service = TestBed.inject(AppSettingsService);
    await service.update({ noticeSeconds: 5 });
    expect(TestBed.inject(Notifier).dismissAfterSeconds).toBe(5);
  });

  it('keeps the old value and tells the author when the core refuses a change', async () => {
    await setupHarness();
    const service = TestBed.inject(AppSettingsService);
    const before = service.settings().versionsKept;
    expect(await service.update({ versionsKept: -1 })).toBe(false);
    expect(service.settings().versionsKept).toBe(before);
    expect(TestBed.inject(Notifier).notices()).toHaveLength(1);
  });
});
