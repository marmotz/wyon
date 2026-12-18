import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { BibleStore } from '../../bible/bible-store';
import { allByTestId, byTestId, fill, setupHarness } from '../../../testing/harness';
import { SheetPanel } from './sheet-panel';
import { SheetPanelService } from './sheet-panel.service';

async function render() {
  const { api } = await setupHarness({ project: true });
  await TestBed.inject(BibleStore).load(true);
  const fixture = TestBed.createComponent(SheetPanel);
  const panel = TestBed.inject(SheetPanelService);
  const sheets = await api.listSheets();
  return { fixture, panel, sheets, el: fixture.nativeElement as HTMLElement };
}

describe('SheetPanel', () => {
  it('shows an empty state', async () => {
    const { fixture, el } = await render();
    await fixture.whenStable();
    expect(byTestId(el, 'panel-empty')).toBeTruthy();
  });

  it('shows the opened sheets with their filled fields and followable links', async () => {
    const { fixture, panel, sheets, el } = await render();
    const alice = sheets.find((s) => s.title === 'Alice Martin')!;
    panel.open(alice.id);
    await fixture.whenStable();
    await fixture.whenStable();
    const card = byTestId(el, `panel-card-${alice.id}`);
    expect(card.textContent).toContain('Alice Martin');
    expect(card.textContent).toContain('Protagonist');
    const follow = allByTestId(card, 'card-follow');
    expect(follow.map((f) => f.textContent?.trim())).toEqual(expect.arrayContaining(['Robert Machin', 'Brindemer']));
    expect(byTestId(card, 'card-links-title').textContent?.trim()).toBe('Links');
    follow.find((f) => f.textContent?.includes('Brindemer'))!.click();
    await fixture.whenStable();
    expect(panel.entries()).toHaveLength(2);
  });

  it('is read-only and shows only what is filled', async () => {
    const { fixture, panel, sheets, el } = await render();
    const alice = sheets.find((s) => s.title === 'Alice Martin')!;
    panel.open(alice.id);
    await fixture.whenStable();
    await fixture.whenStable();
    const card = byTestId(el, `panel-card-${alice.id}`);
    expect(card.querySelector('input, textarea, select')).toBeNull();
    const labels = [...card.querySelectorAll('dt')].map((d) => d.textContent?.trim());
    expect(labels.length).toBeGreaterThan(0);
    expect(card.querySelectorAll('dd').length).toBe(labels.length);
    expect([...card.querySelectorAll('dd')].every((d) => (d.textContent ?? '').trim() !== '')).toBe(true);
  });

  it('pin, collapse and close buttons drive the service', async () => {
    const { fixture, panel, sheets, el } = await render();
    panel.open(sheets[0]!.id);
    await fixture.whenStable();
    expect(byTestId(el, 'card-pin').getAttribute('aria-pressed')).toBe('false');
    byTestId(el, 'card-pin').click();
    await fixture.whenStable();
    expect(panel.entries()[0]?.pinned).toBe(true);
    expect(byTestId(el, 'card-pin').getAttribute('aria-pressed')).toBe('true');
    expect(byTestId(el, 'card-pin').getAttribute('aria-label')).toBe('Unpin');
    byTestId(el, 'card-collapse').click();
    await fixture.whenStable();
    expect(panel.entries()[0]?.collapsed).toBe(true);
    expect(el.querySelector('.sheet-card-body')).toBeNull();
    byTestId(el, 'card-close').click();
    await fixture.whenStable();
    expect(panel.entries()).toEqual([]);
  });

  it('has no move arrows, auto badge or text edit link, and edits through an icon link', async () => {
    const { fixture, panel, sheets, el } = await render();
    const alice = sheets.find((s) => s.title === 'Alice Martin')!;
    panel.setAutomatic([alice.id], 'ctx');
    await fixture.whenStable();
    await fixture.whenStable();
    const card = byTestId(el, `panel-card-${alice.id}`);
    expect(el.querySelector('[data-testid="card-up"], [data-testid="card-down"]')).toBeNull();
    expect(card.querySelector('.chip:not(.status):not(.tag)')).toBeNull();
    expect(card.textContent).not.toContain('auto');
    const edit = byTestId(card, 'card-edit');
    expect(edit.getAttribute('href')).toBe(`/bible/sheets/${alice.id}`);
    expect(edit.getAttribute('aria-label')).toBe('Edit the sheet');
    expect(byTestId(card, 'card-pin').querySelector('svg')).toBeTruthy();
  });

  it('shows the identity in the header, and a collapsed card has no body', async () => {
    const { fixture, panel, sheets, el } = await render();
    const alice = sheets.find((s) => s.title === 'Alice Martin')!;
    panel.open(alice.id);
    await fixture.whenStable();
    await fixture.whenStable();
    const card = byTestId(el, `panel-card-${alice.id}`);
    expect(byTestId(byTestId(card, 'card-collapse'), 'identity-name').textContent?.trim()).toBe('Alice Martin');
    expect(card.querySelector('.sheet-card-body')).toBeTruthy();
    byTestId(card, 'card-collapse').click();
    await fixture.whenStable();
    expect(card.querySelector('.sheet-card-body')).toBeNull();
    expect(byTestId(card, 'identity-name')).toBeTruthy();
  });

  it('opens a sheet found by its title', async () => {
    const { fixture, panel, sheets, el } = await render();
    fill(byTestId(el, 'panel-search'), 'brind');
    await fixture.whenStable();
    const suggestion = byTestId(el, 'panel-suggestion');
    expect(suggestion.textContent).toContain('Brindemer');
    suggestion.click();
    await fixture.whenStable();
    expect(panel.entries().map((e) => e.id)).toEqual([sheets.find((s) => s.title === 'Brindemer')!.id]);
  });

  it('the hide button hides the panel', async () => {
    const { fixture, panel, el } = await render();
    panel.show();
    await fixture.whenStable();
    byTestId(el, 'panel-hide').click();
    expect(panel.visible()).toBe(false);
  });
});
