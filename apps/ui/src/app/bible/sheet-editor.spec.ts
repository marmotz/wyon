import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { CommandRegistry } from '../core/commands/command-registry';
import { ProjectState } from '../core/project/project-state';
import { allByTestId, byTestId, fill, setupHarness } from '../../testing/harness';
import { SheetPanelService } from '../shell/panel/sheet-panel.service';
import { SheetEditor } from './sheet-editor';

const routes = [{ path: 'bible', children: [] }];
const blur = (el: HTMLElement): void => {
  el.querySelector('[data-testid="sheet-editor"]')!.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
};
const wait = (ms = 25): Promise<void> => new Promise((r) => setTimeout(r, ms));

async function render(title = 'Alice Martin') {
  const h = await setupHarness({ project: true, routes });
  const sheet = (await h.api.listSheets()).find((s) => s.title === title)!;
  const fixture = TestBed.createComponent(SheetEditor);
  fixture.componentRef.setInput('id', sheet.id);
  await fixture.whenStable();
  await wait();
  await fixture.whenStable();
  return { ...h, sheet, fixture, el: fixture.nativeElement as HTMLElement };
}

describe('SheetEditor', () => {
  it('has the link map button on the same line as the sheet title', async () => {
    const { el } = await render();
    const row = byTestId(el, 'title').parentElement!;
    expect(row.className).toContain('title-row');
    expect(row.contains(byTestId(el, 'to-map'))).toBe(true);
  });

  it('fills the panel with the linked sheets and no longer offers an open-in-panel button', async () => {
    const { el, sheet } = await render();
    expect(el.querySelector('[data-testid="open-in-panel"]')).toBeNull();
    const panel = TestBed.inject(SheetPanelService);
    expect(panel.context()).toBe(sheet.id);
    expect(panel.entries().length).toBeGreaterThan(0);
  });

  it('shows the common fields and the fields of the type, all optional', async () => {
    const { el } = await render();
    expect(byTestId<HTMLInputElement>(el, 'title').value).toBe('Alice Martin');
    expect(byTestId<HTMLSelectElement>(el, 'type').value).toBe('character');
    const names = allByTestId(el, 'type-fields').flatMap((f) => [...f.querySelectorAll('[data-testid^="field-"]')].map((e) => e.getAttribute('data-testid')));
    expect(names).toEqual(expect.arrayContaining(['field-identities', 'field-role', 'field-birthDate', 'field-voice']));
    expect(el.querySelector('[data-testid="save"]')).toBeNull();
    expect(byTestId(el, 'save-state').textContent).toContain('Saved');
  });

  it('shows another set of fields for another type', async () => {
    const { el } = await render('Brindemer');
    expect(el.querySelector('[data-testid="field-placeType"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="field-role"]')).toBeNull();
  });

  it('marks the sheet dirty on edit and saves only what changed', async () => {
    const { api, sheet, fixture, el } = await render();
    fill(byTestId(el, 'title'), 'Alice M.');
    fill(el.querySelector('[data-testid="field-role"] textarea')!, 'Narrator');
    fill(byTestId(el, 'tags'), 'hero');
    byTestId(el, 'tags').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await fixture.whenStable();
    fill(byTestId(el, 'tags'), 'lead');
    byTestId(el, 'tags').dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
    await fixture.whenStable();
    expect(byTestId(el, 'dirty')).toBeTruthy();
    blur(el);
    await wait();
    await fixture.whenStable();
    const saved = await api.getSheet(sheet.id);
    expect(saved.title).toBe('Alice M.');
    expect(saved.fields['role']).toBe('Narrator');
    expect(saved.tags).toEqual(['hero', 'lead']);
    expect(el.querySelector('[data-testid="dirty"]')).toBeNull();
  });

  it('clears a field by emptying it', async () => {
    const { api, sheet, fixture, el } = await render();
    fill(el.querySelector('[data-testid="field-role"] textarea')!, '');
    await fixture.whenStable();
    blur(el);
    await wait();
    expect((await api.getSheet(sheet.id)).fields['role']).toBeUndefined();
  });

  it('refuses to save an invalid date and shows it in red on the field', async () => {
    const { api, sheet, fixture, el } = await render();
    fill(el.querySelector('[data-testid="field-birthDate"] input')!, 'yesterday');
    await fixture.whenStable();
    expect(byTestId(el, 'field-birthDate').classList.contains('invalid')).toBe(true);
    expect(byTestId(el, 'field-birthDate').textContent).toContain('Invalid value');
    blur(el);
    await wait();
    expect((await api.getSheet(sheet.id)).fields['birthDate']).not.toBe('yesterday');
    fill(el.querySelector('[data-testid="field-birthDate"] input')!, '1985-03');
    await fixture.whenStable();
    expect(el.querySelector('[data-testid="field-birthDate"].invalid')).toBeNull();
  });

  it('saves by itself after a pause in typing, without any action', async () => {
    const { api, sheet, fixture, el } = await render();
    fill(byTestId(el, 'title'), 'Auto saved');
    await fixture.whenStable();
    expect((await api.getSheet(sheet.id)).title).toBe('Alice Martin');
    await wait(1800);
    expect((await api.getSheet(sheet.id)).title).toBe('Auto saved');
  }, 10000);

  it('saves when the screen is left', async () => {
    const { api, sheet, fixture, el } = await render();
    fill(byTestId(el, 'title'), 'On leave');
    await fixture.whenStable();
    fixture.destroy();
    await wait();
    expect((await api.getSheet(sheet.id)).title).toBe('On leave');
  });

  it('changes the type, keeping the values', async () => {
    const { api, sheet, fixture, el } = await render();
    fill(byTestId(el, 'type'), 'idea', 'change');
    await fixture.whenStable();
    blur(el);
    await wait();
    const saved = await api.getSheet(sheet.id);
    expect(saved.type).toBe('idea');
    expect(saved.fields['role'] ?? saved.extra['role']).toBe('Protagonist');
  });

  it('shows the problems of the consistency check on the sheet', async () => {
    const { sheet, fixture, el } = await render();
    const state = TestBed.inject(ProjectState);
    state.report.set({
      ...state.report()!,
      problems: [{ kind: 'invalid-value', severity: 'warning', message: 'role: expected text', entityId: sheet.id, field: 'role', repairable: false }],
    });
    await fixture.whenStable();
    expect(byTestId(el, 'sheet-problems').textContent).toContain('role: expected text');
    expect(byTestId(el, 'field-role').classList.contains('invalid')).toBe(true);
  });

  it('plans an appearance in a text, then removes it', async () => {
    const { api, sheet, fixture, el } = await render();
    const text = (await api.listTexts())[0]!;
    fill(byTestId(el, 'appearance-add'), text.id, 'change');
    await fixture.whenStable();
    blur(el);
    await wait();
    await fixture.whenStable();
    expect((await api.getSheet(sheet.id)).appearances).toEqual([{ text: text.id, planned: true }]);
    byTestId(el, 'appearance-planned').click();
    await fixture.whenStable();
    blur(el);
    await wait();
    expect((await api.getSheet(sheet.id)).appearances).toEqual([{ text: text.id }]);
    await fixture.whenStable();
    byTestId(el, 'appearance-remove').click();
    await fixture.whenStable();
    blur(el);
    await wait();
    expect((await api.getSheet(sheet.id)).appearances).toEqual([]);
  });

  it('saves from the Mod+S command while the editor is alive, and unregisters it after', async () => {
    const { api, sheet, fixture, el } = await render();
    const registry = TestBed.inject(CommandRegistry);
    expect(registry.get('sheet.save')?.enabled?.()).toBe(false);
    fill(byTestId(el, 'title'), 'Via shortcut');
    await fixture.whenStable();
    expect(registry.handleKey({ key: 's', ctrlKey: true, metaKey: false, altKey: false, shiftKey: false })).toBe(true);
    await wait();
    expect((await api.getSheet(sheet.id)).title).toBe('Via shortcut');
    fixture.destroy();
    expect(registry.get('sheet.save')).toBeUndefined();
  });

  it('deletes after a confirmation and goes back to the list', async () => {
    const { api, sheet, fixture, el } = await render();
    byTestId(el, 'delete').click();
    await fixture.whenStable();
    expect(await api.listSheets()).toHaveLength(4);
    byTestId(el, 'delete-confirm').click();
    await wait(40);
    expect(await api.listSheets()).toHaveLength(3);
    expect((await api.listSheets()).some((s) => s.id === sheet.id)).toBe(false);
    expect(TestBed.inject(Router).url).toBe('/bible');
  });

  it('says so when the sheet does not exist', async () => {
    await setupHarness({ project: true, routes });
    const fixture = TestBed.createComponent(SheetEditor);
    fixture.componentRef.setInput('id', 'missing');
    await fixture.whenStable();
    await wait();
    await fixture.whenStable();
    expect(byTestId(fixture.nativeElement, 'sheet-missing')).toBeTruthy();
  });
});
