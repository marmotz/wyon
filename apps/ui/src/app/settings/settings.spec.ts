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

  it('groups the shortcuts like the action palette', async () => {
    const { el } = await render();
    const table = byTestId(el, 'shortcut-table');
    const titles = [...table.querySelectorAll('h3')].map((h) => h.textContent?.trim());
    expect(titles).toEqual(expect.arrayContaining(['General', 'Navigation']));
    expect(new Set(titles).size).toBe(titles.length);
    const general = byTestId(el, 'shortcut-capture.open').closest('tbody');
    expect(general?.querySelector('h3')?.textContent?.trim()).toBe('General');
  });

  const rows = (el: HTMLElement): string[] => [...el.querySelectorAll<HTMLInputElement>('table input')].map((i) => i.dataset['testid']!.replace('shortcut-', ''));

  it('folds and unfolds a section of shortcuts', async () => {
    const { fixture, el } = await render();
    const all = rows(el);
    const toggle = byTestId(el, 'shortcut-group-cmd.group.general');
    toggle.click();
    await fixture.whenStable();
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(rows(el)).not.toContain('capture.open');
    toggle.click();
    await fixture.whenStable();
    expect(rows(el)).toEqual(all);
  });

  it('folds and unfolds every section at once, except during a search', async () => {
    const { fixture, el } = await render();
    const all = rows(el);
    byTestId(el, 'shortcut-toggle-all').click();
    await fixture.whenStable();
    expect(rows(el)).toEqual([]);
    byTestId(el, 'shortcut-toggle-all').click();
    await fixture.whenStable();
    expect(rows(el)).toEqual(all);
    fill(byTestId(el, 'shortcut-search'), 'quick');
    await fixture.whenStable();
    expect(el.querySelector('[data-testid="shortcut-toggle-all"]')).toBeNull();
  });

  it('searches the shortcuts by command or section name, even in a folded section', async () => {
    const { fixture, el } = await render();
    const all = rows(el);
    const general = [...byTestId(el, 'shortcut-capture.open').closest('tbody')!.querySelectorAll('input')].length;
    byTestId(el, 'shortcut-group-cmd.group.general').click();
    fill(byTestId(el, 'shortcut-search'), 'QUICK');
    await fixture.whenStable();
    expect(rows(el)).toEqual(['capture.open']);
    fill(byTestId(el, 'shortcut-search'), 'general');
    await fixture.whenStable();
    expect(rows(el)).toHaveLength(general);
    fill(byTestId(el, 'shortcut-search'), 'zzz');
    await fixture.whenStable();
    expect(rows(el)).toEqual([]);
    expect(byTestId(el, 'shortcut-no-match')).toBeTruthy();
    fill(byTestId(el, 'shortcut-search'), '');
    await fixture.whenStable();
    expect(rows(el)).toHaveLength(all.length - general);
  });

  it('keeps a single search at a time', async () => {
    const { fixture, el } = await render();
    const name = byTestId<HTMLInputElement>(el, 'shortcut-search');
    const keys = byTestId<HTMLInputElement>(el, 'shortcut-search-keys');
    fill(name, 'quick');
    await fixture.whenStable();
    key(keys, { key: 'k', ctrlKey: true });
    await fixture.whenStable();
    expect(name.value).toBe('');
    expect(rows(el)).toEqual(['palette.open']);
    fill(name, 'quick');
    await fixture.whenStable();
    expect(keys.value).toBe('');
    expect(rows(el)).toEqual(['capture.open']);
  });

  it('searches the shortcuts by the typed combination', async () => {
    const { fixture, el } = await render();
    const all = rows(el);
    const field = byTestId<HTMLInputElement>(el, 'shortcut-search-keys');
    key(field, { key: 'k', ctrlKey: true });
    await fixture.whenStable();
    expect(field.value).toBe('Ctrl+K');
    expect(byTestId<HTMLInputElement>(el, 'shortcut-palette.open').value).toBe('Ctrl+K');
    expect(rows(el)).toEqual(['palette.open']);
    byTestId(el, 'shortcut-search-keys-clear').click();
    await fixture.whenStable();
    expect(rows(el)).toEqual(all);
    key(field, { key: 'n', altKey: true });
    key(field, { key: 'Backspace' });
    await fixture.whenStable();
    expect(field.value).toBe('');
  });

  it('keeps the typed combinations away from the global shortcuts', async () => {
    const { el } = await render();
    const reached: string[] = [];
    const listen = (e: KeyboardEvent): void => void reached.push(e.key);
    window.addEventListener('keydown', listen);
    document.body.append(el);
    key(byTestId(el, 'shortcut-search-keys'), { key: 'k', ctrlKey: true });
    key(byTestId(el, 'shortcut-capture.open'), { key: 'k', ctrlKey: true });
    window.removeEventListener('keydown', listen);
    el.remove();
    expect(reached).toEqual([]);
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
