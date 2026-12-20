import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { describe, expect, it } from 'vitest';
import { CommandRegistry } from '../core/commands/command-registry';
import { AppSettingsService } from '../core/settings/app-settings.service';
import { UiPrefs } from '../core/settings/ui-prefs';
import { allByTestId, byTestId, fill, selectedValue, chooseOption, setupHarness } from '../../testing/harness';
import { Settings } from './settings';

const wait = (ms = 25): Promise<void> => new Promise((r) => setTimeout(r, ms));

async function render(project = false) {
  const h = await setupHarness({ project });
  TestBed.inject(CommandRegistry).init();
  const fixture = TestBed.createComponent(Settings);
  await fixture.whenStable();
  await wait();
  await fixture.whenStable();
  return { ...h, fixture, el: fixture.nativeElement as HTMLElement, app: TestBed.inject(AppSettingsService) };
}

const key = (el: HTMLElement, init: KeyboardEventInit): void => {
  el.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }));
};

describe('Settings', () => {
  it('switches the interface language live and remembers it', async () => {
    const { fixture, el, app } = await render();
    expect(el.querySelector('h1')?.textContent).toBe('Settings');
    await chooseOption(fixture, el, 'interface-language', 'fr');
    await wait(60);
    await fixture.whenStable();
    expect(el.querySelector('h1')?.textContent).toBe('Réglages');
    expect(app.settings().language).toBe('fr');
    expect(TestBed.inject(TranslocoService).getActiveLang()).toBe('fr');
  });

  it('changes the startup mode and the number of versions kept', async () => {
    const { api, fixture, el, app } = await render();
    expect(selectedValue(el, 'startup')).toBe('home');
    await chooseOption(fixture, el, 'startup', 'last-project');
    fill(byTestId(el, 'versions-kept'), '7', 'change');
    await wait();
    expect(app.settings().startup).toBe('last-project');
    expect((await api.getSettings()).versionsKept).toBe(7);
  });

  it('changes how long the messages stay', async () => {
    const { api, el } = await render();
    expect(byTestId<HTMLInputElement>(el, 'notice-seconds').value).toBe('30');
    fill(byTestId(el, 'notice-seconds'), '0', 'change');
    await wait();
    expect((await api.getSettings()).noticeSeconds).toBe(0);
  });

  it('changes the open target for another project', async () => {
    const { api, el, app, fixture } = await render();
    expect(selectedValue(el, 'open-target')).toBe('ask');
    for (const target of ['new-window', 'same-window', 'ask'] as const) {
      await chooseOption(fixture, el, 'open-target', target);
      await wait();
      expect(app.settings().openTarget).toBe(target);
      expect((await api.getSettings()).openTarget).toBe(target);
    }
  });

  it('refuses a bad number of versions and tells the author', async () => {
    const { el, app } = await render();
    fill(byTestId(el, 'versions-kept'), '-3', 'change');
    await wait();
    expect(app.settings().versionsKept).toBe(10);
  });

  it('changes the theme (this device) and offers no panel side', async () => {
    const { fixture, el } = await render();
    const prefs = TestBed.inject(UiPrefs);
    await chooseOption(fixture, el, 'theme', 'dark');
    expect(prefs.prefs()).toMatchObject({ theme: 'dark' });
    expect(el.querySelector('[data-testid="panel-side"]')).toBeNull();
  });

  it('offers the five palettes, honey first, and applies the chosen one', async () => {
    const { el, fixture } = await render();
    const prefs = TestBed.inject(UiPrefs);
    expect(selectedValue(el, 'palette')).toBe('honey');
    byTestId(el, 'palette').click();
    await fixture.whenStable();
    const options = [...el.querySelectorAll<HTMLElement>('[data-testid^="palette-"]')].map((o) => o.dataset['value']);
    expect(options).toEqual(['honey', 'terracotta', 'sage', 'plum', 'rose']);
    byTestId(el, 'palette-plum').click();
    await fixture.whenStable();
    expect(prefs.prefs().palette).toBe('plum');
    expect(selectedValue(el, 'palette')).toBe('plum');
  });

  it('records a new shortcut, refuses a conflict, and resets to the default', async () => {
    const { fixture, el, api } = await render();
    const registry = TestBed.inject(CommandRegistry);
    const field = byTestId(el, 'shortcut-capture.open');
    key(field, { key: 'c', altKey: true });
    await wait();
    await fixture.whenStable();
    expect(registry.shortcutOf('capture.open')).toBe('Alt+C');
    expect((await api.getSettings()).shortcuts).toEqual({ 'capture.open': 'Alt+C' });
    key(field, { key: 'k', ctrlKey: true });
    await wait();
    await fixture.whenStable();
    expect(byTestId(el, 'shortcut-conflict').textContent).toContain('already used');
    expect(registry.shortcutOf('capture.open')).toBe('Alt+C');
    byTestId(el, 'shortcut-reset-capture.open').click();
    await wait();
    expect(registry.shortcutOf('capture.open')).toBe('Alt+N');
  });

  it('ignores a bare key without modifier as a shortcut', async () => {
    const { el } = await render();
    key(byTestId(el, 'shortcut-capture.open'), { key: 'x' });
    await wait();
    expect(TestBed.inject(CommandRegistry).shortcutOf('capture.open')).toBe('Alt+N');
  });

  it('turns the changelog page after an update off, and links to it', async () => {
    const { api, fixture, el } = await render();
    const box = byTestId<HTMLInputElement>(el, 'show-changelog');
    expect(box.checked).toBe(true);
    box.click();
    await wait();
    await fixture.whenStable();
    expect((await api.getSettings()).showChangelog).toBe(false);
    expect(byTestId(el, 'changelog-link').getAttribute('href')).toBe('/changelog');
  });

  it('leaves the project settings to the project home', async () => {
    const { el } = await render(true);
    expect(el.querySelector('[data-testid="project-settings"]')).toBeNull();
    expect(el.querySelector('[data-testid="project-title"]')).toBeNull();
  });
});
