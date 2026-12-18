import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CommandRegistry } from '../core/commands/command-registry';
import { ProjectState } from '../core/project/project-state';
import { allByTestId, byTestId, choiceValue, fill, pickChoice, setupHarness, waitFor } from '../../testing/harness';
import { stubObjectUrls } from '../../testing/object-urls';
import { Notifier } from '../core/util/notifier';
import { ARC_COLORS } from '../structure/arc-colors';
import { SheetPanelService } from '../shell/panel/sheet-panel.service';
import { SheetEditor } from './sheet-editor';

const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);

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
  it('has the link map button on the same line as the sheet title while the panel is closed', async () => {
    const { el, fixture } = await render();
    const panel = TestBed.inject(SheetPanelService);
    panel.hide();
    fixture.detectChanges();
    const row = byTestId(el, 'title').closest('.title-row')!;
    expect(row.contains(byTestId(el, 'to-map'))).toBe(true);
  });

  it('puts the delete icon in the title row, after the map button, and asks to confirm', async () => {
    const { el, fixture, sheet } = await render();
    TestBed.inject(SheetPanelService).hide();
    fixture.detectChanges();
    const row = byTestId(el, 'title').closest('.title-row')!;
    const del = byTestId(el, 'delete');
    expect(row.contains(del)).toBe(true);
    expect(del.querySelector('svg')).toBeTruthy();
    expect(del.getAttribute('aria-label')).toBe(`Delete the sheet "${sheet.title}"`);
    expect(del.title).toBe(`Delete the sheet "${sheet.title}"`);
    expect(del.classList.contains('danger-icon')).toBe(true);
    expect(byTestId(el, 'to-map').compareDocumentPosition(del) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const popover = el.querySelector<HTMLElement>('.delete-popover')!;
    expect(popover.getAttribute('popover')).toBe('auto');
    expect(popover.contains(byTestId(el, 'delete-confirm'))).toBe(true);
    expect(del.getAttribute('aria-expanded')).toBe('false');
    del.click();
    fixture.detectChanges();
    expect(del.getAttribute('aria-expanded')).toBe('true');
    expect(popover.style.top).not.toBe('');
  });

  it('hides that button while the panel is open', async () => {
    const { el, fixture } = await render();
    TestBed.inject(SheetPanelService).show();
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="to-map"]')).toBeNull();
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

  it('shows the last save date and time next to "Saved" once the sheet has been saved', async () => {
    const { el, fixture } = await render();
    const editor = fixture.debugElement.children[0]!.componentInstance as { original: { update(f: (s: unknown) => unknown): void } };
    editor.original.update((s) => ({ ...(s as object), updatedAt: '2026-12-15T10:30:00.000Z' }));
    fixture.detectChanges();
    const at = byTestId(el, 'saved-at');
    expect(at.getAttribute('datetime')).toBe('2026-12-15T10:30:00.000Z');
    const d = new Date('2026-12-15T10:30:00.000Z');
    const pad = (n: number): string => String(n).padStart(2, '0');
    expect(at.textContent).toMatch(/^Saved on .*2026 at \d{2}:\d{2}$/);
    expect(at.textContent).toContain(`at ${pad(d.getHours())}:${pad(d.getMinutes())}`);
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

  describe('avatar', () => {
    // jsdom has neither createImageBitmap nor a canvas: stand-ins make toAvatarPng produce `png`.
    const stubImageDecoding = (): void => {
      vi.stubGlobal('createImageBitmap', vi.fn().mockResolvedValue({ width: 40, height: 20, close: vi.fn() }));
      vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: vi.fn() } as unknown as CanvasRenderingContext2D);
      vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb) => cb(new Blob([png], { type: 'image/png' })));
    };
    beforeEach(() => stubObjectUrls());
    afterEach(() => {
      vi.restoreAllMocks();
      vi.unstubAllGlobals();
    });

    const pick = async (el: HTMLElement, file: File): Promise<void> => {
      const input = byTestId<HTMLInputElement>(el, 'avatar-file');
      Object.defineProperty(input, 'files', { value: [file], configurable: true });
      input.dispatchEvent(new Event('change', { bubbles: true }));
      await wait();
    };

    it('offers the arc colors plus a default, and applies a chosen color at once, outside the draft', async () => {
      const { api, sheet, fixture, el } = await render();
      const picker = byTestId(el, 'avatar-color');
      expect(byTestId<HTMLButtonElement>(el, 'avatar-remove').disabled).toBe(true);
      byTestId(picker, 'choice-trigger').click();
      await fixture.whenStable();
      expect(allByTestId(picker, 'choice-option').map((o) => o.dataset['value'])).toEqual(['default', ...ARC_COLORS]);
      picker.querySelector<HTMLElement>(`[data-testid="choice-option"][data-value="${ARC_COLORS[2]}"]`)!.click();
      await fixture.whenStable();
      await wait();
      await fixture.whenStable();
      expect((await api.getSheet(sheet.id)).avatar).toEqual({ color: ARC_COLORS[2] });
      expect(choiceValue(picker)).toBe(ARC_COLORS[2]);
      expect(el.querySelector('[data-testid="dirty"]')).toBeNull();
      expect(byTestId(el, 'avatar-editor').querySelector<HTMLElement>('[data-testid="avatar-initial"]')!.style.background).not.toBe('');
    });

    it('has a pencil icon beside the title, shown by CSS on hover and hidden on focus', async () => {
      const { el } = await render();
      const icon = byTestId(el, 'title-edit-icon');
      expect(icon.parentElement!.classList.contains('title-field')).toBe(true);
      expect(icon.parentElement!.querySelector('[data-testid="title"]')).not.toBeNull();
      expect(icon.getAttribute('aria-hidden')).toBe('true');
    });

    it('focuses the title with the caret at the end when clicking beside its text', async () => {
      const { el } = await render();
      const input = byTestId<HTMLInputElement>(el, 'title');
      input.value = 'Alice';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      byTestId(el, 'title-edit-icon').parentElement!.click();
      expect(document.activeElement).toBe(input);
      expect(input.selectionStart).toBe(input.value.length);
    });

    it('puts the avatar editor at the top of the fields, not in the header', async () => {
      const { el } = await render();
      const editor = byTestId(el, 'avatar-editor');
      expect(editor.closest('header')).toBeNull();
      const body = editor.closest('.detail-body')!;
      expect(body).not.toBeNull();
      expect(editor.compareDocumentPosition(byTestId(el, 'type')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it('imports an image as a thumbnail and shows it', async () => {
      stubImageDecoding();
      const { api, sheet, fixture, el } = await render();
      await pick(el, new File(['x'], 'face.jpg', { type: 'image/jpeg' }));
      await fixture.whenStable();
      expect((await api.getSheet(sheet.id)).avatar).toEqual({ image: `avatars/${sheet.id}.png` });
      expect(await api.getSheetAvatarImage(sheet.id)).toEqual(png);
      await waitFor(() => el.querySelector('[data-testid="avatar-image"]') !== null);
      expect(el.querySelector('[data-testid="dirty"]')).toBeNull();
    });

    it('with an image, the colour is a "choose" placeholder that goes away once a colour is picked, and the button offers to replace', async () => {
      stubImageDecoding();
      const { sheet, api, fixture, el } = await render();
      const picker = byTestId(el, 'avatar-color');
      expect(byTestId(el, 'avatar-image-button').textContent!.trim()).toBe('Choose an image');
      await pick(el, new File(['x'], 'face.jpg', { type: 'image/jpeg' }));
      await fixture.whenStable();
      expect(choiceValue(picker)).toBe('');
      expect(byTestId(el, 'avatar-image-button').textContent!.trim()).toBe('Replace the image');
      byTestId(picker, 'choice-trigger').click();
      await fixture.whenStable();
      expect(allByTestId(picker, 'choice-option')[0]!.dataset['value']).toBe('');
      picker.querySelector<HTMLElement>(`[data-testid="choice-option"][data-value="${ARC_COLORS[1]}"]`)!.click();
      await wait();
      await fixture.whenStable();
      expect((await api.getSheet(sheet.id)).avatar).toEqual({ color: ARC_COLORS[1] });
      byTestId(picker, 'choice-trigger').click();
      await fixture.whenStable();
      expect(allByTestId(picker, 'choice-option').map((o) => o.dataset['value'])).toEqual(['default', ...ARC_COLORS]);
      expect(byTestId(el, 'avatar-image-button').textContent!.trim()).toBe('Choose an image');
    });

    it('removes the avatar with the remove button and with the default choice', async () => {
      const { api, sheet, fixture, el } = await render();
      await api.setSheetAvatar(sheet.id, { color: ARC_COLORS[0] });
      await pickChoice(fixture, byTestId(el, 'avatar-color'), ARC_COLORS[1]!);
      await wait();
      await fixture.whenStable();
      expect((await api.getSheet(sheet.id)).avatar).toEqual({ color: ARC_COLORS[1] });
      byTestId(el, 'avatar-remove').click();
      await wait();
      await fixture.whenStable();
      expect((await api.getSheet(sheet.id)).avatar).toBeUndefined();
      expect(byTestId<HTMLButtonElement>(el, 'avatar-remove').disabled).toBe(true);
      await pickChoice(fixture, byTestId(el, 'avatar-color'), ARC_COLORS[0]!);
      await wait();
      await pickChoice(fixture, byTestId(el, 'avatar-color'), 'default');
      await wait();
      expect((await api.getSheet(sheet.id)).avatar).toBeUndefined();
    });

    it('keeps the sheet and says so when the file is not a readable image', async () => {
      vi.stubGlobal('createImageBitmap', vi.fn().mockRejectedValue(new Error('not an image')));
      const { api, sheet, el } = await render();
      await pick(el, new File(['nope'], 'notes.txt', { type: 'text/plain' }));
      expect((await api.getSheet(sheet.id)).avatar).toBeUndefined();
      expect(TestBed.inject(Notifier).notices().map((n) => n.key)).toContain('sheet.avatar-error');
    });
  });
});
