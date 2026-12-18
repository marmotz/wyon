import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { describe, expect, it } from 'vitest';
import { buildRoutes } from '../app.routes';
import { CommandRegistry } from '../core/commands/command-registry';
import { UiPrefs } from '../core/settings/ui-prefs';
import { SPACES } from '../spaces';
import { allByTestId, byTestId, setupHarness, waitFor } from '../../testing/harness';
import { AppShell } from './app-shell';
import { CaptureService } from './capture/capture.service';
import { PaletteService } from './palette/palette.service';
import { SheetPanelService } from './panel/sheet-panel.service';
import { Notifier } from '../core/util/notifier';

const wait = (ms = 25): Promise<void> => new Promise((r) => setTimeout(r, ms));
const press = (init: KeyboardEventInit): void => {
  window.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }));
};

async function render(project = true) {
  const h = await setupHarness({ project, routes: buildRoutes(SPACES) });
  const fixture = TestBed.createComponent(AppShell);
  await fixture.whenStable();
  return { ...h, fixture, el: fixture.nativeElement as HTMLElement };
}

describe('AppShell', () => {
  it('lays out the navigation and the main zone, panel closed by default', async () => {
    const { el } = await render();
    expect(el.querySelector('wyon-nav')).not.toBeNull();
    expect(el.querySelector('main#main')).not.toBeNull();
    expect(el.querySelector('[data-testid="sheet-panel"]')).toBeNull();
  });

  it('opens the palette and capture from their keyboard shortcuts, on any screen', async () => {
    const { fixture } = await render();
    press({ key: 'k', ctrlKey: true });
    expect(TestBed.inject(PaletteService).isOpen()).toBe(true);
    TestBed.inject(PaletteService).close();
    press({ key: 'n', altKey: true });
    await fixture.whenStable();
    expect(TestBed.inject(CaptureService).isOpen()).toBe(true);
  });

  it('navigates with Alt+number and with the palette commands', async () => {
    const { fixture } = await render();
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/home');
    press({ key: '3', altKey: true });
    await waitFor(() => TestBed.inject(Router).url === '/bible');
    await TestBed.inject(CommandRegistry).run('nav.consistency');
    await waitFor(() => TestBed.inject(Router).url === '/consistency');
    void fixture;
  });

  it('does not run project commands without a project', async () => {
    await render(false);
    press({ key: 'n', altKey: true });
    expect(TestBed.inject(CaptureService).isOpen()).toBe(false);
    press({ key: '3', altKey: true });
    await wait();
    expect(TestBed.inject(Router).url).not.toBe('/bible');
  });

  it('shows the sheet panel on the right, with no side switch', async () => {
    const { fixture, el } = await render();
    TestBed.inject(SheetPanelService).show();
    await fixture.whenStable();
    expect(el.querySelector('[data-testid="sheet-panel"]')).not.toBeNull();
    expect(el.hasAttribute('data-panel-side')).toBe(false);
  });

  it('has a panel toggle button in the central block, with the right labels', async () => {
    const { fixture, el } = await render();
    const panelBtn = byTestId(el, 'panel-button');
    expect(panelBtn.getAttribute('aria-label')).toBe('Open the sheet panel');
    panelBtn.click();
    await fixture.whenStable();
    expect(TestBed.inject(SheetPanelService).visible()).toBe(true);
    expect(byTestId(el, 'panel-button').getAttribute('aria-label')).toBe('Close the sheet panel');
    expect(el.querySelector('[data-testid="topbar"], [data-testid="nav-toggle"]')).toBeNull();
    expect(byTestId(el, 'panel-button').closest('.center')).not.toBeNull();
  });

  it('toggles the panel with Mod+J', async () => {
    await render();
    press({ key: 'j', ctrlKey: true });
    expect(TestBed.inject(SheetPanelService).visible()).toBe(true);
    press({ key: 'j', ctrlKey: true });
    expect(TestBed.inject(SheetPanelService).visible()).toBe(false);
  });

  it('loads the bible when a project opens so the panel and palette can find sheets', async () => {
    const { fixture } = await render();
    await wait();
    await fixture.whenStable();
    const { BibleStore } = await import('../bible/bible-store');
    expect(TestBed.inject(BibleStore).sheets()).toHaveLength(4);
  });

  it('shows notices, translated, and lets the author dismiss them', async () => {
    const { fixture, el } = await render();
    TestBed.inject(Notifier).info('capture.needs-project');
    await fixture.whenStable();
    const notices = allByTestId(el, 'notice');
    expect(notices).toHaveLength(1);
    expect(notices[0]!.textContent).toContain('Open a project first');
    (notices[0]!.querySelector('button') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(byTestId(el, 'notices').querySelector('[data-testid="notice"]')).toBeNull();
  });

  it('shows the link of a notice, and following it dismisses the notice', async () => {
    const { fixture, el } = await render();
    TestBed.inject(Notifier).info('capture.classified.text', undefined, { link: { labelKey: 'capture.open-text', url: '/writing/abc' } });
    await fixture.whenStable();
    const link = byTestId(el, 'notice-link');
    expect(link.textContent).toContain('Open the text');
    expect(link.getAttribute('href')).toBe('/writing/abc');
    link.click();
    await fixture.whenStable();
    expect(el.querySelector('[data-testid="notice-link"]')).toBeNull();
  });
});
