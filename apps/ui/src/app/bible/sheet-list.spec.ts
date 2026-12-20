import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { allByTestId, byTestId, fill, setupHarness } from '../../testing/harness';
import { SheetList } from './sheet-list';

const routes = [{ path: 'bible/sheets/:id', children: [] }];

async function render(inputs: Record<string, unknown> = {}) {
  const h = await setupHarness({ project: true, routes });
  const fixture = TestBed.createComponent(SheetList);
  for (const [k, v] of Object.entries(inputs)) fixture.componentRef.setInput(k, v);
  await fixture.whenStable();
  await new Promise((r) => setTimeout(r, 15));
  await fixture.whenStable();
  return { ...h, fixture, el: fixture.nativeElement as HTMLElement };
}

const titles = (el: HTMLElement): string[] => allByTestId(el, 'sheet-row').map((r) => r.querySelector('[data-testid="identity-name"]')!.textContent!.trim());

describe('SheetList', () => {
  beforeEach(() => localStorage.clear());

  it('keeps the open sheet listed when the filters leave it out, and scrolls to it', async () => {
    const original = Element.prototype.scrollIntoView;
    const scrolled: string[] = [];
    Element.prototype.scrollIntoView = function (this: Element) {
      scrolled.push(this.querySelector('[data-testid="identity-name"]')!.textContent!.trim());
    };
    try {
      const { fixture, el, api } = await render();
      const robert = (await api.listSheets()).find((s) => s.title === 'Robert Machin')!;
      fill(byTestId(el, 'filter-text'), 'brinde');
      await fixture.whenStable();
      expect(titles(el)).toEqual(['Brindemer']);
      await TestBed.inject(Router).navigate(['/bible/sheets', robert.id]);
      await fixture.whenStable();
      expect(titles(el)).toEqual(['Robert Machin', 'Brindemer']);
      expect(byTestId(el, 'sheet-count').textContent).toContain('1');
      expect(scrolled).toEqual(['Robert Machin']);
    } finally {
      Element.prototype.scrollIntoView = original;
    }
  });

  it('lists every sheet under its type, alphabetically inside each type, with the counts', async () => {
    const { fixture, el } = await render();
    expect(titles(el)).toEqual(['Alice Martin', 'Robert Machin', 'Brindemer', 'A storm that never ends']);
    expect([...el.querySelectorAll('.group-toggle')].map((h) => h.lastElementChild!.textContent)).toEqual(['2', '1', '1']);
    expect(allByTestId(el, 'sheet-row')[0]!.querySelector('.avatar')!.textContent!.trim()).toBe('A');
  });

  it('draws each row avatar from the sheet: its color, else the default', async () => {
    const h = await setupHarness({ project: true, routes });
    const alice = (await h.api.listSheets()).find((s) => s.title === 'Alice Martin')!;
    await h.api.setSheetAvatar(alice.id, { color: '#1c7ed6' });
    const fixture = TestBed.createComponent(SheetList);
    await fixture.whenStable();
    await new Promise((r) => setTimeout(r, 15));
    await fixture.whenStable();
    const rows = allByTestId(fixture.nativeElement as HTMLElement, 'sheet-row');
    expect((rows[0]!.querySelector('.avatar') as HTMLElement).style.background).toBe('rgb(28, 126, 214)');
    expect((rows[1]!.querySelector('.avatar') as HTMLElement).style.background).toBe('');
  });

  it('counts the sheets', async () => {
    const { fixture, el } = await render();
    expect(byTestId(el, 'sheet-count').textContent).toContain('4 sheets');
    byTestId(el, 'filter-types').click();
    await fixture.whenStable();
    expect(byTestId(el, 'filter-types-character').textContent).toContain('2');
  });

  it('filters by type, text, status and tag, and resets', async () => {
    const { fixture, el } = await render();
    byTestId(el, 'filter-types').click();
    await fixture.whenStable();
    byTestId(el, 'filter-types-character').click();
    await fixture.whenStable();
    expect(titles(el)).toEqual(['Alice Martin', 'Robert Machin']);
    fill(byTestId(el, 'filter-text'), 'ROB');
    await fixture.whenStable();
    expect(titles(el)).toEqual(['Robert Machin']);
    byTestId(el, 'filter-reset').click();
    await fixture.whenStable();
    expect(titles(el)).toHaveLength(4);
  });

  it('accepts several statuses and several tags at once', async () => {
    const { api } = await setupHarness({ project: true, routes });
    const sheets = await api.listSheets();
    const alice = sheets.find((s) => s.title === 'Alice Martin')!;
    const robert = sheets.find((s) => s.title === 'Robert Machin')!;
    await api.updateSheet(alice.id, { status: 'done', tags: ['hero'] });
    await api.updateSheet(robert.id, { status: 'todo', tags: ['villain'] });
    const fixture = TestBed.createComponent(SheetList);
    await fixture.whenStable();
    await new Promise((r) => setTimeout(r, 15));
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    byTestId(el, 'filter-status').click();
    await fixture.whenStable();
    byTestId(el, 'filter-status-done').click();
    byTestId(el, 'filter-status-todo').click();
    await fixture.whenStable();
    expect(titles(el)).toEqual(['Alice Martin', 'Robert Machin']);
    expect(allByTestId(el, 'filter-chip-status')).toHaveLength(2);
    byTestId(el, 'filter-tags').click();
    await fixture.whenStable();
    byTestId(el, 'filter-tags-hero').click();
    byTestId(el, 'filter-tags-villain').click();
    await fixture.whenStable();
    expect(titles(el)).toEqual(['Alice Martin', 'Robert Machin']);
    allByTestId(el, 'filter-chip-tag')[0]!.click();
    await fixture.whenStable();
    expect(titles(el)).toEqual(['Robert Machin']);
  });

  it('puts the chips and the reset button below the filter block, so the selects never move', async () => {
    const { fixture, el } = await render();
    byTestId(el, 'filter-types').click();
    await fixture.whenStable();
    byTestId(el, 'filter-types-character').click();
    await fixture.whenStable();
    const panel = byTestId(el, 'filter-panel');
    expect(panel.contains(byTestId(el, 'filter-text'))).toBe(true);
    expect(panel.contains(byTestId(el, 'filter-chips'))).toBe(true);
    expect(panel.contains(byTestId(el, 'sheet-count'))).toBe(false);
    const details = el.querySelector('details.list-filters')!;
    const chips = byTestId(el, 'filter-chips');
    const chip = byTestId(el, 'filter-chip-type');
    expect(chip.getAttribute('data-kind')).toBe('type');
    expect(chip.querySelector('svg.nav-icon')).toBeTruthy();
    expect(details.compareDocumentPosition(chips) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(chips.contains(byTestId(el, 'filter-reset'))).toBe(true);
  });

  it('filters by status and by tag', async () => {
    const { api } = await setupHarness({ project: true, routes });
    const alice = (await api.listSheets()).find((s) => s.title === 'Alice Martin')!;
    await api.updateSheet(alice.id, { status: 'done', tags: ['hero'] });
    const fixture = TestBed.createComponent(SheetList);
    await fixture.whenStable();
    await new Promise((r) => setTimeout(r, 15));
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    byTestId(el, 'filter-status').click();
    await fixture.whenStable();
    byTestId(el, 'filter-status-done').click();
    await fixture.whenStable();
    expect(titles(el)).toEqual(['Alice Martin']);
    byTestId(el, 'filter-status-done').click();
    byTestId(el, 'filter-tags').click();
    await fixture.whenStable();
    byTestId(el, 'filter-tags-hero').click();
    await fixture.whenStable();
    expect(titles(el)).toEqual(['Alice Martin']);
    fill(byTestId(el, 'filter-text'), 'zzz');
    await fixture.whenStable();
    expect(byTestId(el, 'sheet-empty')).toBeTruthy();
    expect(allByTestId(el, 'sheet-count')).toHaveLength(0);
  });

  it('shows the status of a row as a coloured chip, and plain text when there is none', async () => {
    const { api } = await setupHarness({ project: true, routes });
    const alice = (await api.listSheets()).find((s) => s.title === 'Alice Martin')!;
    await api.updateProjectSettings({ statuses: [{ id: 'todo', color: 'orange' }, { id: 'done', name: 'Finished', color: 'blue' }] });
    await api.updateSheet(alice.id, { status: 'done' });
    const fixture = TestBed.createComponent(SheetList);
    await fixture.whenStable();
    await new Promise((r) => setTimeout(r, 15));
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const chip = byTestId(el, 'row-status');
    expect(chip.dataset['color']).toBe('blue');
    expect(chip.textContent).toContain('Finished');
    expect(allByTestId(el, 'row-status')).toHaveLength(1);
  });

  it('shows an icon before each type in the creation select', async () => {
    const { fixture, el } = await render();
    byTestId(el, 'new-sheet').click();
    await fixture.whenStable();
    byTestId(el, 'create-type').click();
    await fixture.whenStable();
    const options = Array.from(el.querySelectorAll<HTMLElement>('[data-testid^="create-type-"]'));
    expect(options).toHaveLength(8);
    expect(options.every((o) => o.querySelector('svg.icon path') !== null)).toBe(true);
    expect(byTestId(el, 'create-type').querySelector('svg.icon')).not.toBeNull();
  });

  it('creates a sheet of the chosen type and opens its editor', async () => {
    const { fixture, el } = await render();
    byTestId(el, 'new-sheet').click();
    await fixture.whenStable();
    byTestId(el, 'create-type').click();
    await fixture.whenStable();
    byTestId(el, 'create-type-place').click();
    fill(byTestId(el, 'create-title'), 'Harbour');
    await fixture.whenStable();
    byTestId(el, 'create-submit').click();
    await new Promise((r) => setTimeout(r, 30));
    expect(TestBed.inject(Router).url).toMatch(/^\/bible\/sheets\//);
  });

  it('opens the creation form when asked by the palette (?new=1)', async () => {
    const { fixture, el } = await render({ new: '1' });
    await new Promise((r) => setTimeout(r));
    await fixture.whenStable();
    expect(byTestId(el, 'create-form')).toBeTruthy();
  });

  it('collapses a type group, hides its rows and keeps the state across renders', async () => {
    const { fixture, el } = await render();
    const toggle = byTestId(el, 'group-toggle-character');
    expect(toggle.hasAttribute('wyon-button')).toBe(true);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    toggle.click();
    await fixture.whenStable();
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(el.querySelector('#group-character')).toBeNull();
    expect(titles(el)).toEqual(['Brindemer', 'A storm that never ends']);
    expect(toggle.lastElementChild!.textContent).toBe('2');
    fixture.destroy();
    const again = TestBed.createComponent(SheetList);
    await again.whenStable();
    await new Promise((r) => setTimeout(r, 15));
    await again.whenStable();
    const el2 = again.nativeElement as HTMLElement;
    expect(byTestId(el2, 'group-toggle-character').getAttribute('aria-expanded')).toBe('false');
    expect(titles(el2)).toHaveLength(2);
  });

  it('keeps the open sheet visible when its type is collapsed', async () => {
    const { fixture, el } = await render();
    const router = TestBed.inject(Router);
    const rows = allByTestId(el, 'sheet-row');
    const link = rows[1]!.querySelector('a')!;
    await router.navigateByUrl(link.getAttribute('href')!);
    await fixture.whenStable();
    byTestId(el, 'group-toggle-character').click();
    await fixture.whenStable();
    expect(byTestId(el, 'group-toggle-character').getAttribute('aria-expanded')).toBe('false');
    expect(titles(el)).toEqual(['Robert Machin', 'Brindemer', 'A storm that never ends']);
    expect(byTestId(el, 'group-toggle-character').lastElementChild!.textContent).toBe('2');
  });

  it('does not change the collapsed state when filtering, searching or resetting', async () => {
    const { fixture, el } = await render();
    byTestId(el, 'group-toggle-character').click();
    await fixture.whenStable();
    byTestId(el, 'filter-types').click();
    await fixture.whenStable();
    byTestId(el, 'filter-types-character').click();
    fill(byTestId(el, 'filter-text'), 'alice');
    await fixture.whenStable();
    expect(byTestId(el, 'group-toggle-character').getAttribute('aria-expanded')).toBe('false');
    byTestId(el, 'filter-reset').click();
    await fixture.whenStable();
    expect(byTestId(el, 'group-toggle-character').getAttribute('aria-expanded')).toBe('false');
  });

  it('shows the filtered count and hides a type with no result', async () => {
    const { fixture, el } = await render();
    fill(byTestId(el, 'filter-text'), 'robert');
    await fixture.whenStable();
    expect(byTestId(el, 'group-toggle-character').lastElementChild!.textContent).toBe('1');
    expect(el.querySelectorAll('.group-toggle')).toHaveLength(1);
  });

  it('collapses and expands only the visible types with the global button', async () => {
    const { fixture, el } = await render();
    expect(byTestId(el, 'sheet-count').parentElement).toBe(byTestId(el, 'toggle-all-groups').closest('wyon-toggle-all')!.parentElement);
    const all = byTestId(el, 'toggle-all-groups');
    expect(all.textContent).toContain('Collapse all');
    expect(all.querySelector('[data-testid="icon-collapse-all"]')).toBeTruthy();
    fill(byTestId(el, 'filter-text'), 'robert');
    await fixture.whenStable();
    all.click();
    await fixture.whenStable();
    expect(byTestId(el, 'group-toggle-character').getAttribute('aria-expanded')).toBe('false');
    expect(all.textContent).toContain('Expand all');
    expect(all.querySelector('[data-testid="icon-expand-all"]')).toBeTruthy();
    expect(all.querySelector('[data-testid="icon-collapse-all"]')).toBeNull();
    byTestId(el, 'filter-reset').click();
    await fixture.whenStable();
    const expanded = [...el.querySelectorAll('.group-toggle')].filter((t) => t.getAttribute('aria-expanded') === 'true');
    expect(expanded).toHaveLength(2);
    expect(all.textContent).toContain('Collapse all');
    all.click();
    await fixture.whenStable();
    expect(el.querySelectorAll('.group-toggle[aria-expanded="false"]')).toHaveLength(3);
    all.click();
    await fixture.whenStable();
    expect(el.querySelectorAll('.group-toggle[aria-expanded="true"]')).toHaveLength(3);
  });

  it('shows a removable chip per active filter, even when the filter block is closed', async () => {
    const { fixture, el } = await render();
    expect(el.querySelector('[data-testid="filter-reset"]')).toBeNull();
    byTestId(el, 'filter-types').click();
    await fixture.whenStable();
    byTestId(el, 'filter-types-character').click();
    await fixture.whenStable();
    byTestId(el, 'filter-types-place').click();
    fill(byTestId(el, 'filter-text'), 'ali');
    await fixture.whenStable();
    expect(el.querySelector('details')!.open).toBe(false);
    expect(allByTestId(el, 'filter-chip-type')).toHaveLength(2);
    expect(byTestId(el, 'filter-chip-text').textContent).toContain('ali');
    byTestId(el, 'filter-chip-text').click();
    await fixture.whenStable();
    expect(el.querySelector('[data-testid="filter-chip-text"]')).toBeNull();
    expect((byTestId(el, 'filter-text') as HTMLInputElement).value).toBe('');
    allByTestId(el, 'filter-chip-type')[0]!.click();
    await fixture.whenStable();
    expect(allByTestId(el, 'filter-chip-type')).toHaveLength(1);
    byTestId(el, 'filter-reset').click();
    await fixture.whenStable();
    expect(el.querySelector('[data-testid="filter-chip-type"]')).toBeNull();
    expect(el.querySelector('[data-testid="filter-reset"]')).toBeNull();
    expect(titles(el)).toHaveLength(4);
  });

  it('restores the filters of the project on a new render and forgets them on reset', async () => {
    const { fixture, el } = await render();
    fill(byTestId(el, 'filter-text'), 'robert');
    await fixture.whenStable();
    fixture.destroy();
    const again = TestBed.createComponent(SheetList);
    await again.whenStable();
    await new Promise((r) => setTimeout(r, 15));
    await again.whenStable();
    const el2 = again.nativeElement as HTMLElement;
    expect((byTestId(el2, 'filter-text') as HTMLInputElement).value).toBe('robert');
    expect(titles(el2)).toEqual(['Robert Machin']);
    byTestId(el2, 'filter-reset').click();
    await again.whenStable();
    again.destroy();
    const third = TestBed.createComponent(SheetList);
    await third.whenStable();
    expect((byTestId(third.nativeElement as HTMLElement, 'filter-text') as HTMLInputElement).value).toBe('');
  });

  it('drops a remembered status or tag that no longer exists once the sheets are loaded', async () => {
    const { fixture, el } = await render();
    const key = Object.keys(localStorage).find((k) => k.startsWith('wyon.sheet-filters:')) ?? '';
    fixture.destroy();
    const stale = JSON.stringify({ types: [], statuses: ['gone'], tags: ['vanished'], query: '' });
    localStorage.setItem(key || 'wyon.sheet-filters:unknown', stale);
    const again = TestBed.createComponent(SheetList);
    await again.whenStable();
    await new Promise((r) => setTimeout(r, 15));
    await again.whenStable();
    const el2 = again.nativeElement as HTMLElement;
    expect(el2.querySelector('[data-testid="filter-chip-status"]')).toBeNull();
    expect(el2.querySelector('[data-testid="filter-chip-tag"]')).toBeNull();
    expect(titles(el2)).toHaveLength(4);
    expect(el).toBeTruthy();
  });
});
