import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { describe, expect, it } from 'vitest';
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

const titles = (el: HTMLElement): string[] => allByTestId(el, 'sheet-row').map((r) => r.querySelector('a')!.textContent!.trim());

describe('SheetList', () => {
  it('lists every sheet under its type, alphabetically inside each type, with the counts', async () => {
    const { el } = await render();
    expect(titles(el)).toEqual(['Alice Martin', 'Robert Machin', 'Brindemer', 'A storm that never ends']);
    expect([...el.querySelectorAll('.group-title')].map((h) => h.lastElementChild!.textContent)).toEqual(['2', '1', '1']);
    expect(allByTestId(el, 'sheet-row')[0]!.querySelector('.avatar')!.textContent!.trim()).toBe('A');
    expect(byTestId(el, 'sheet-count').textContent).toContain('4 sheets');
    expect(byTestId(el, 'filter-character').textContent).toContain('(2)');
  });

  it('filters by type, text, status and tag, and resets', async () => {
    const { fixture, el } = await render();
    byTestId(el, 'filter-character').click();
    await fixture.whenStable();
    expect(titles(el)).toEqual(['Alice Martin', 'Robert Machin']);
    fill(byTestId(el, 'filter-text'), 'ROB');
    await fixture.whenStable();
    expect(titles(el)).toEqual(['Robert Machin']);
    byTestId(el, 'filter-reset').click();
    await fixture.whenStable();
    expect(titles(el)).toHaveLength(4);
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
    fill(byTestId(el, 'filter-status'), 'done', 'change');
    await fixture.whenStable();
    expect(titles(el)).toEqual(['Alice Martin']);
    fill(byTestId(el, 'filter-status'), '', 'change');
    fill(byTestId(el, 'filter-tag'), 'hero', 'change');
    await fixture.whenStable();
    expect(titles(el)).toEqual(['Alice Martin']);
    fill(byTestId(el, 'filter-text'), 'zzz');
    await fixture.whenStable();
    expect(byTestId(el, 'sheet-empty')).toBeTruthy();
  });

  it('shows an icon before each type in the creation select', async () => {
    const { fixture, el } = await render();
    byTestId(el, 'new-sheet').click();
    await fixture.whenStable();
    byTestId(el, 'create-type').click();
    await fixture.whenStable();
    const options = Array.from(el.querySelectorAll<HTMLElement>('[data-testid^="create-type-"]'));
    expect(options).toHaveLength(8);
    expect(options.every((o) => o.querySelector('svg.nav-icon path') !== null)).toBe(true);
    expect(byTestId(el, 'create-type').querySelector('svg.nav-icon')).not.toBeNull();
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
});
