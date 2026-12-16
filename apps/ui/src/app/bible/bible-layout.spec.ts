import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { byTestId, setupHarness } from '../../testing/harness';
import { SheetPanelService } from '../shell/panel/sheet-panel.service';
import { BIBLE_ROUTES } from './bible.routes';

async function render(url: string) {
  const h = await setupHarness({ project: true, routes: [{ path: 'bible', children: BIBLE_ROUTES }] });
  const { Bible } = await import('./bible-layout').then((m) => ({ Bible: m.BibleLayout }));
  const fixture = TestBed.createComponent(Bible);
  await TestBed.inject(Router).navigateByUrl(url);
  await fixture.whenStable();
  await new Promise((r) => setTimeout(r, 30));
  await fixture.whenStable();
  return { ...h, fixture, el: fixture.nativeElement as HTMLElement };
}

describe('BibleLayout', () => {
  it('shows the list on the left and a hint while no sheet is open', async () => {
    const { el } = await render('/bible');
    expect(byTestId(el, 'sheet-list')).toBeTruthy();
    expect(byTestId(el, 'bible-pick')).toBeTruthy();
    expect(el.querySelector('[data-testid="sheet-editor"]')).toBeNull();
  });

  it('opens the sheet panel by default', async () => {
    await render('/bible');
    expect(TestBed.inject(SheetPanelService).visible()).toBe(true);
  });

  it('keeps the list next to the open sheet', async () => {
    const { api, el } = await render('/bible');
    const [first] = await api.listSheets();
    await TestBed.inject(Router).navigateByUrl(`/bible/sheets/${first!.id}`);
    await new Promise((r) => setTimeout(r, 60));
    expect(byTestId(el, 'sheet-list')).toBeTruthy();
    expect(byTestId(el, 'sheet-editor')).toBeTruthy();
    expect(el.querySelector('[data-testid="bible-pick"]')).toBeNull();
    expect(el.querySelector('a.active')).not.toBeNull();
  });
});
