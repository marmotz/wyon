import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { allByTestId, byTestId, chooseOption, fill, selectedValue, setupHarness, textOf, waitFor } from '../../testing/harness';
import { createWordDesk } from '../../testing/word-desk';
import { Export } from './export';
import { ExportStore } from './export-store';

const wait = (ms = 30): Promise<void> => new Promise((r) => setTimeout(r, ms));

async function render(cancel = false) {
  const desk = createWordDesk();
  const h = await setupHarness({ project: true, ...desk.options, ...(cancel ? { saveFile: async () => null } : {}) });
  const part = await h.api.createSection({ title: 'Part one' });
  const a = await h.api.createText({ title: 'Alpha', body: 'Alpha body text.', parentId: part.id });
  const b = await h.api.createText({ title: 'Beta', body: 'Beta body text.', parentId: part.id });
  const fixture = TestBed.createComponent(Export);
  const settle = async (): Promise<void> => {
    await wait();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  await fixture.whenStable();
  await settle();
  const store = TestBed.inject(ExportStore);
  /** Clicks "Export" and waits for the file to be written (the format writers load on first use). */
  const run = async (): Promise<void> => {
    byTestId(fixture.nativeElement as HTMLElement, 'export-run').click();
    await waitFor(() => !store.busy());
    await settle();
  };
  return { ...h, desk, part, a, b, fixture, el: fixture.nativeElement as HTMLElement, store, settle, run };
}

const rowOf = (el: HTMLElement, id: string): HTMLElement => allByTestId(el, 'selection-row').find((r) => r.dataset['id'] === id)!;

describe('Export', () => {
  it('lists the plan with every text checked, and the format choices', async () => {
    const { el, store } = await render();
    expect(allByTestId(el, 'selection-row').map((r) => r.textContent!.trim())).toEqual(['Chapter 1', 'Part one', 'Alpha', 'Beta']);
    expect(textOf(el, '[data-testid="selection-count"]')).toBe('3 of 3 texts');
    expect(store.format()).toBe('docx');
    expect(byTestId(el, 'format-docx').getAttribute('aria-checked')).toBe('true');
    expect(store.request()).toEqual({ format: 'docx' });
    expect(['docx', 'markdown', 'txt', 'epub', 'pdf'].every((f) => el.querySelector(`[data-testid="format-${f}"]`))).toBe(true);
  });

  it('warns about the texts outside the plan, which are not exported', async () => {
    const { el, api, a, settle } = await render();
    expect(el.querySelector('[data-testid="export-unplaced"]')).toBeNull();
    await api.detachText(a.id);
    await TestBed.inject(ExportStore).load();
    await settle();
    const warning = byTestId(el, 'export-unplaced');
    expect(warning.textContent).toContain('One text outside the plan will not be exported');
    expect(warning.textContent).toContain('Alpha');
    expect(byTestId(el, 'to-structure').getAttribute('href')).toContain('/structure');
  });

  it('exports the whole work in the chosen format and reports the file', async () => {
    const { el, desk, settle, run } = await render();
    byTestId(el, 'format-markdown').click();
    await settle();
    await run();
    expect(desk.saved.at(-1)!.format).toBe('markdown');
    expect(textOf(el, '[data-testid="export-done"]')).toContain('/exports/demo-project.md');
    expect(textOf(el, '[data-testid="export-done"]')).toContain('3 texts');
    expect(el.querySelector('[data-testid="export-word-hint"]')).toBeNull();
  });

  it('exports only what is checked: a whole section, or one text', async () => {
    const { el, desk, part, b, settle, run } = await render();
    byTestId(el, 'format-txt').click();
    // uncheck "Chapter 1": the section stays
    rowOf(el, listIds(el)[0]!).querySelector<HTMLInputElement>('input')!.click();
    await settle();
    expect(textOf(el, '[data-testid="selection-count"]')).toBe('2 of 3 texts');
    await run();
    const content = desk.saved.at(-1)!.content as string;
    expect(content).toContain('Alpha body text.');
    expect(content).toContain('Beta body text.');
    expect(content).not.toContain('The rain');
    // now only "Beta"
    rowOf(el, part.id).querySelector<HTMLInputElement>('input')!.click();
    await settle();
    expect(textOf(el, '[data-testid="selection-count"]')).toBe('0 of 3 texts');
    expect(byTestId<HTMLButtonElement>(el, 'export-run').disabled).toBe(true);
    rowOf(el, b.id).querySelector<HTMLInputElement>('input')!.click();
    await settle();
    await run();
    const only = desk.saved.at(-1)!.content as string;
    expect(only).toContain('Beta body text.');
    expect(only).not.toContain('Alpha body text.');
  });

  it('shows a section as partly checked when only some of its texts are', async () => {
    const { el, a, part, settle } = await render();
    rowOf(el, a.id).querySelector<HTMLInputElement>('input')!.click();
    await settle();
    expect(rowOf(el, part.id).querySelector<HTMLInputElement>('input')!.indeterminate).toBe(true);
    byTestId(el, 'select-none').click();
    await settle();
    expect(textOf(el, '[data-testid="selection-count"]')).toBe('0 of 3 texts');
    byTestId(el, 'select-all').click();
    await settle();
    expect(textOf(el, '[data-testid="selection-count"]')).toBe('3 of 3 texts');
  });

  it('takes the footnote placement from the project unless the author chooses another', async () => {
    const { el, fixture, store, api, settle } = await render();
    await api.updateProjectSettings({ footnotes: 'book-end' });
    await store.load();
    await settle();
    expect(byTestId(el, 'notes').textContent).toContain('book');
    await chooseOption(fixture, el, 'notes', 'chapter-end');
    expect(store.request()).toEqual({ format: 'docx', notes: 'chapter-end' });
    expect(selectedValue(el, 'notes')).toBe('chapter-end');
    await chooseOption(fixture, el, 'notes', '');
    expect(store.request()).toEqual({ format: 'docx' });
  });

  it('chooses who the Word file is for, among known people and by name', async () => {
    const { el, store, settle } = await render();
    expect(el.querySelector('[data-testid="recipients"]')).not.toBeNull();
    fill(byTestId(el, 'recipient-input'), ' Editor ');
    byTestId(el, 'recipient-add').click();
    await settle();
    expect(store.request()).toEqual({ format: 'docx', targets: ['Editor'] });
    expect(textOf(el, '[data-testid="recipients-chosen"]')).toContain('Editor');
    byTestId(el, 'format-markdown').click();
    await settle();
    expect(el.querySelector('[data-testid="recipients"]')).toBeNull();
    expect(store.request()).toEqual({ format: 'markdown' });
  });

  it('keeps a snapshot of a Word export and says so', async () => {
    const { el, api, run } = await render();
    await run();
    expect(el.querySelector('[data-testid="export-word-hint"]')).not.toBeNull();
    expect(await api.listExportSnapshots()).toHaveLength(1);
  });

  it('lists the kept Word exports and deletes one', async () => {
    const { el, settle, run } = await render();
    expect(el.querySelector('[data-testid="snapshots-empty"]')).not.toBeNull();
    await run();
    expect(allByTestId(el, 'snapshot')).toHaveLength(1);
    byTestId(el, 'snapshot-delete').click();
    await settle();
    expect(allByTestId(el, 'snapshot')).toHaveLength(0);
    expect(el.querySelector('[data-testid="snapshots-empty"]')).not.toBeNull();
  });

  it('offers the page size and margins for a PDF only', async () => {
    const { el, fixture, store, settle } = await render();
    expect(el.querySelector('[data-testid="page-size"]')).toBeNull();
    byTestId(el, 'format-pdf').click();
    await settle();
    await chooseOption(fixture, el, 'page-size', 'A5');
    await chooseOption(fixture, el, 'page-margin', '3cm');
    expect(store.request()).toEqual({ format: 'pdf', pageSize: 'A5', pageMargin: '3cm' });
    byTestId(el, 'format-epub').click();
    await settle();
    expect(store.request()).toEqual({ format: 'epub' });
  });

  it('says so when the save dialog is cancelled', async () => {
    const { el, run } = await render(true);
    await run();
    expect(el.querySelector('[data-testid="export-cancelled"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="export-done"]')).toBeNull();
  });
});

function listIds(el: HTMLElement): string[] {
  return allByTestId(el, 'selection-row').map((r) => r.dataset['id']!);
}
