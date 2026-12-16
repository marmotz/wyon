import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { describe, expect, it } from 'vitest';
import { CommandRegistry } from '../core/commands/command-registry';
import { AppSettingsService } from '../core/settings/app-settings.service';
import { UiPrefs } from '../core/settings/ui-prefs';
import { allByTestId, byTestId, fill, setupHarness } from '../../testing/harness';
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
  it('hides the project level when no project is open', async () => {
    const { el } = await render();
    expect(el.querySelector('[data-testid="project-settings"]')).toBeNull();
  });

  it('switches the interface language live and remembers it', async () => {
    const { fixture, el, app } = await render();
    expect(el.querySelector('h1')?.textContent).toBe('Settings');
    fill(byTestId(el, 'interface-language'), 'fr', 'change');
    await wait(60);
    await fixture.whenStable();
    expect(el.querySelector('h1')?.textContent).toBe('Réglages');
    expect(app.settings().language).toBe('fr');
    expect(TestBed.inject(TranslocoService).getActiveLang()).toBe('fr');
  });

  it('changes the startup mode and the number of versions kept', async () => {
    const { api, el, app } = await render();
    fill(byTestId(el, 'startup'), 'last-project', 'change');
    fill(byTestId(el, 'versions-kept'), '7', 'change');
    await wait();
    expect(app.settings().startup).toBe('last-project');
    expect((await api.getSettings()).versionsKept).toBe(7);
  });

  it('refuses a bad number of versions and tells the author', async () => {
    const { el, app } = await render();
    fill(byTestId(el, 'versions-kept'), '-3', 'change');
    await wait();
    expect(app.settings().versionsKept).toBe(10);
  });

  it('changes the theme and the side of the panel (this device)', async () => {
    const { el } = await render();
    const prefs = TestBed.inject(UiPrefs);
    fill(byTestId(el, 'theme'), 'dark', 'change');
    fill(byTestId(el, 'panel-side'), 'left', 'change');
    expect(prefs.prefs()).toMatchObject({ theme: 'dark', panelSide: 'left' });
  });

  it('offers the five palettes, honey first, and applies the chosen one', async () => {
    const { el, fixture } = await render();
    const prefs = TestBed.inject(UiPrefs);
    expect(allByTestId(el, 'palette').length).toBe(1);
    expect(el.querySelectorAll('[data-testid^="palette-"]').length).toBe(5);
    expect(byTestId(el, 'palette-honey').getAttribute('aria-pressed')).toBe('true');
    byTestId(el, 'palette-plum').click();
    await fixture.whenStable();
    expect(prefs.prefs().palette).toBe('plum');
    expect(byTestId(el, 'palette-plum').getAttribute('aria-pressed')).toBe('true');
    expect(byTestId(el, 'palette-honey').getAttribute('aria-pressed')).toBe('false');
  });

  it('edits the progress statuses: add, rename, remove, save', async () => {
    const { api, fixture, el } = await render();
    expect(allByTestId(el, 'status-id').map((i) => (i as HTMLInputElement).value)).toEqual(['todo', 'done']);
    byTestId(el, 'status-add').click();
    await fixture.whenStable();
    const ids = allByTestId<HTMLInputElement>(el, 'status-id');
    fill(ids[2]!, 'review');
    await fixture.whenStable();
    allByTestId(el, 'status-remove')[0]!.click();
    await fixture.whenStable();
    byTestId(el, 'status-editor').dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    await wait();
    expect((await api.getSettings()).statuses.map((s) => s.id)).toEqual(['done', 'review']);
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

  it('edits the project settings when a project is open', async () => {
    const { api, fixture, el } = await render(true);
    expect(byTestId<HTMLInputElement>(el, 'project-title').value).toBe('Demo project');
    fill(byTestId(el, 'project-title'), 'Renamed', 'change');
    fill(byTestId(el, 'work-language'), 'en-US', 'change');
    fill(byTestId(el, 'footnotes'), 'book-end', 'change');
    fill(byTestId(el, 'author'), 'A. Writer', 'change');
    await wait(60);
    await fixture.whenStable();
    expect(await api.getProjectSettings()).toMatchObject({ title: 'Renamed', language: 'en-US', footnotes: 'book-end', author: 'A. Writer' });
    fill(byTestId(el, 'author'), '', 'change');
    await wait();
    expect((await api.getProjectSettings()).author).toBeUndefined();
  });
});
