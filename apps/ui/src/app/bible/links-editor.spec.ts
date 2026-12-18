import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { SheetPanelService } from '../shell/panel/sheet-panel.service';
import { allByTestId, byTestId, chooseOption, fill, setupHarness } from '../../testing/harness';
import { BibleStore } from './bible-store';
import { LinksEditor } from './links-editor';

async function render(title = 'Alice Martin') {
  const { api } = await setupHarness({ project: true });
  const store = TestBed.inject(BibleStore);
  await store.load();
  const sheet = store.sheets().find((s) => s.title === title)!;
  await store.detail(sheet.id);
  const fixture = TestBed.createComponent(LinksEditor);
  fixture.componentRef.setInput('sheetId', sheet.id);
  await fixture.whenStable();
  return { api, store, sheet, fixture, el: fixture.nativeElement as HTMLElement };
}

describe('LinksEditor', () => {
  it('lists the links of the sheet with their label', async () => {
    const { el } = await render();
    const rows = allByTestId(el, 'link-row');
    expect(rows.map((r) => r.querySelector('a')?.textContent?.trim()).sort()).toEqual(['Brindemer', 'Robert Machin']);
    expect(rows.map((r) => r.querySelector<HTMLInputElement>('[data-testid="link-label"]')!.value).sort()).toEqual(['lives in', 'rival of']);
  });

  it('creates a link with a label, written on both sides', async () => {
    const { api, sheet, store, fixture, el } = await render();
    const idea = store.sheets().find((s) => s.type === 'idea')!;
    await chooseOption(fixture, el, 'link-target', idea.id);
    fill(byTestId(el, 'link-new-label'), 'dreams of');
    await fixture.whenStable();
    byTestId(el, 'link-add').click();
    await new Promise((r) => setTimeout(r, 20));
    await fixture.whenStable();
    expect(allByTestId(el, 'link-row')).toHaveLength(3);
    expect((await api.getSheet(idea.id)).links).toEqual([{ to: sheet.id }]);
    expect((await api.getSheet(sheet.id)).links.find((l) => l.to === idea.id)?.label).toBe('dreams of');
  });

  it('renames and removes a link', async () => {
    const { api, sheet, fixture, el } = await render();
    const row = allByTestId(el, 'link-row').find((r) => r.textContent?.includes('Robert'))!;
    fill(row.querySelector('[data-testid="link-label"]')!, 'enemy of', 'change');
    await new Promise((r) => setTimeout(r, 20));
    expect((await api.getSheet(sheet.id)).links.find((l) => l.label === 'enemy of')).toBeTruthy();
    await fixture.whenStable();
    const remove = allByTestId(el, 'link-remove')[0]!;
    expect(remove.querySelector('svg')).toBeTruthy();
    expect(remove.getAttribute('aria-label')).toBe('Delete the link');
    expect(remove.classList.contains('danger-icon')).toBe(true);
    const linkRow = remove.closest('li')!;
    expect(linkRow.lastElementChild).toBe(remove.closest('wyon-delete-button'));
    expect(linkRow.firstElementChild).toBe(allByTestId(el, 'link-panel')[0]);
    expect(byTestId(el, 'link-add').textContent?.trim()).toBe('Link');
    remove.click();
    await new Promise((r) => setTimeout(r, 20));
    await fixture.whenStable();
    expect(allByTestId(el, 'link-row')).toHaveLength(1);
    expect((await api.getSheet(sheet.id)).links).toHaveLength(1);
  });

  it('opens a linked sheet in the panel', async () => {
    const { fixture, el } = await render();
    const open = allByTestId(el, 'link-panel')[0]!;
    expect(open.querySelector('svg')).toBeTruthy();
    expect(open.getAttribute('aria-label')).toBe('Open in the panel');
    open.click();
    await fixture.whenStable();
    expect(TestBed.inject(SheetPanelService).entries()).toHaveLength(1);
  });
});
