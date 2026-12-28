import '../../testing/dom-polyfills';
import { TestBed } from '@angular/core/testing';
import type { ContextMenuRequest, WyonApi } from '@wyon/core';
import { describe, expect, it, vi } from 'vitest';
import { FRENCH_PROFILE } from '../../testing/profiles';
import { allByTestId, byTestId, chooseOption, fakeDataTransfer, fill, fireDrag, selectedValue, setupHarness } from '../../testing/harness';
import { BibleStore } from '../bible/bible-store';
import { CommandRegistry, provideCommands } from '../core/commands/command-registry';
import { Notifier } from '../core/util/notifier';
import { SheetPanelService } from '../shell/panel/sheet-panel.service';
import { EditorPrefs } from './editor-prefs';
import { Writing } from './writing';
import { writingCommands } from './writing-commands';
import { WritingService } from './writing.service';

const routes = [{ path: 'writing/:id', children: [] }, { path: 'writing', children: [] }];

async function render(options: { open?: 'first' | 'none'; setup?: (api: WyonApi) => void } = {}) {
  localStorage.clear();
  const h = await setupHarness({ project: true, routes, providers: [provideCommands(writingCommands)] });
  const a = await h.api.createText({ title: 'Alpha', body: 'Alpha text.' });
  const b = await h.api.createText({ title: 'Beta', body: 'Beta text.' });
  options.setup?.(h.api);
  TestBed.inject(CommandRegistry).init();
  const service = TestBed.inject(WritingService);
  const fixture = TestBed.createComponent(Writing);
  const el = fixture.nativeElement as HTMLElement;
  const settle = async (ms = 25): Promise<void> => {
    await new Promise((r) => setTimeout(r, ms));
    fixture.detectChanges();
    await fixture.whenStable();
  };
  if (options.open !== 'none') {
    fixture.componentRef.setInput('id', a.id);
  }
  await settle();
  await settle();
  const controller = () => service.controller()!;
  const doc = (): string => controller().editor.getText();
  return { ...h, a, b, service, fixture, el, settle, controller, doc };
}

describe('Writing: texts and tabs', () => {
  it('opens the text of the route in a tab, with its title, words and body', async () => {
    const { el, a, service, doc } = await render();
    expect(service.activeId()).toBe(a.id);
    expect(allByTestId(el, 'tab').map((t) => t.textContent!.trim())).toEqual(['Alpha']);
    expect(doc()).toBe('Alpha text.');
    expect((byTestId(el, 'text-title') as HTMLInputElement).value).toBe('Alpha');
    expect(byTestId(el, 'word-count').textContent).toContain('2 words');
  });

  it('shows the outline on the left of the page', async () => {
    const { el, settle } = await render();
    if (!el.querySelector('[data-testid="outline"]')) byTestId(el, 'outline-toggle').click();
    await settle();
    expect(byTestId(el, 'outline').nextElementSibling!.classList.contains('writing-main')).toBe(true);
  });

  it('shows what to open when no text is open, and opens one', async () => {
    const { el, service, settle, b } = await render({ open: 'none' });
    expect(byTestId(el, 'writing-empty')).toBeTruthy();
    const choices = allByTestId(el, 'text-choice').map((c) => c.querySelector('.choice-title')!.textContent!.trim());
    expect(choices).toEqual(expect.arrayContaining(['Alpha', 'Beta']));
    allByTestId(el, 'text-choice').find((c) => c.textContent!.includes('Beta'))!.click();
    await settle(60);
    expect(service.activeId()).toBe(b.id);
    expect(el.querySelector('[data-testid="writing-empty"]')).toBeNull();
  });

  it('saves the pending text and records a version when the author switches tabs (D72)', async () => {
    const { el, api, a, b, service, controller, settle, doc } = await render();
    controller().editor.commands.insertContentAt(controller().editor.state.doc.content.size - 1, ' More.');
    await service.open(b.id);
    await settle(80);
    expect(doc()).toBe('Beta text.');
    expect((await api.getText(a.id)).body).toContain('More.');
    expect(await api.listTextVersions(a.id)).toHaveLength(1);
    expect(allByTestId(el, 'tab')).toHaveLength(2);
    allByTestId(el, 'tab')[0]!.click();
    await settle(80);
    expect(doc()).toContain('More.');
  });

  it('reorders the tabs by drag and drop, keeping the current one', async () => {
    const { el, a, b, service, settle } = await render();
    await service.open(b.id);
    await settle(80);
    const tabs = () => allByTestId(el, 'tab').map((t) => t.parentElement!);
    const data = fakeDataTransfer();
    fireDrag(tabs()[1]!, 'dragstart', data);
    fireDrag(tabs()[0]!, 'dragover', data, 120);
    fireDrag(tabs()[0]!, 'drop', data, 120);
    await settle();
    expect(allByTestId(el, 'tab').map((t) => t.textContent!.trim())).toEqual(['Beta', 'Alpha']);
    expect(service.tabs().map((t) => t.id)).toEqual([b.id, a.id]);
    expect(service.activeId()).toBe(b.id);
  });

  it('closes a tab with its button', async () => {
    const { el, b, service, settle } = await render();
    await service.open(b.id);
    await settle(60);
    allByTestId(el, 'tab-close')[1]!.click();
    await settle(60);
    expect(allByTestId(el, 'tab')).toHaveLength(1);
    expect(service.activeId()).not.toBe(b.id);
  });

  it('flags the editor as loaded only once it has taken the focus', async () => {
    const { el, a: first, b, service, settle, fixture } = await render();
    document.body.append(el);
    const editorHasFocus: boolean[] = [];
    const flag = byTestId(el, 'editor');
    const observer = new MutationObserver(() => {
      if (flag.getAttribute('data-loaded') === 'true') editorHasFocus.push(flag.contains(document.activeElement));
    });
    observer.observe(flag, { attributes: true, attributeFilter: ['data-loaded'] });
    fixture.autoDetectChanges();
    await service.open(b.id);
    await settle(80);
    await service.open(first.id);
    await settle(80);
    observer.disconnect();
    el.remove();
    expect(editorHasFocus.length).toBeGreaterThan(0);
    expect(editorHasFocus).not.toContain(false);
  });

  it('flags the editor as loaded once the body of the open text is in it', async () => {
    const { el } = await render();
    expect(byTestId(el, 'editor').getAttribute('data-loaded')).toBe('true');
  });

  it('renames the text from its title field and updates the tab', async () => {
    const { el, api, a, settle } = await render();
    fill(byTestId(el, 'text-title'), 'Prologue', 'change');
    await settle();
    expect((await api.getText(a.id)).title).toBe('Prologue');
    expect(byTestId(el, 'tab').textContent).toContain('Prologue');
  });

  it('creates a new text with the button and moves the author into it', async () => {
    const { el, service, settle, doc } = await render();
    byTestId(el, 'new-text').click();
    await settle(80);
    expect(service.tabs()).toHaveLength(2);
    expect(doc()).toBe('');
  });
});

describe('Writing: page around the text', () => {
  it('lists the texts with their word counts in the plan beside the text, and opens one', async () => {
    const { el, b, service, settle } = await render();
    const rows = allByTestId(el, 'outline-text');
    expect(rows.find((r) => r.getAttribute('aria-current'))!.textContent).toContain('Alpha');
    rows.find((r) => r.textContent!.includes('Beta'))!.click();
    await settle(80);
    expect(service.activeId()).toBe(b.id);
    expect(byTestId(el, 'text-position').textContent).toMatch(/\d+ of \d+/);
  });

  it('hides the plan, and shows it again, with its button', async () => {
    const { el, settle } = await render();
    byTestId(el, 'outline-toggle').click();
    await settle();
    expect(el.querySelector('[data-testid="outline"]')).toBeNull();
    byTestId(el, 'outline-toggle').click();
    await settle();
    expect(byTestId(el, 'outline')).toBeTruthy();
  });

  it('shows the writing aids in place of the plan', async () => {
    const { el, settle } = await render();
    byTestId(el, 'assist-toggle').click();
    await settle();
    expect(byTestId(el, 'assist')).toBeTruthy();
    expect(el.querySelector('[data-testid="outline"]')).toBeNull();
    byTestId(el, 'outline-toggle').click();
    await settle();
    expect(byTestId(el, 'outline')).toBeTruthy();
  });

  it('formats from the toolbar and marks what is in force', async () => {
    const { el, controller, settle } = await render();
    controller().editor.commands.selectAll();
    byTestId(el, 'tool-bold').click();
    await settle();
    expect(controller().editor.isActive('bold')).toBe(true);
    expect(byTestId(el, 'tool-bold').getAttribute('aria-pressed')).toBe('true');
  });

  it('shows the goal of the day when the project has one', async () => {
    const { el, api, settle, fixture } = await render();
    expect(el.querySelector('[data-testid="daily-goal"]')).toBeNull();
    await api.updateProgressGoals({ daily: 500 });
    await fixture.componentInstance['refreshProgress']();
    await settle();
    expect(byTestId(el, 'daily-goal').textContent).toContain('500');
  });
});

describe('Writing: a new text left empty', () => {
  async function newText() {
    const r = await render();
    byTestId(r.el, 'new-text').click();
    await r.settle(80);
    return { ...r, id: r.service.activeId()! };
  }
  const ids = async (api: { listTexts(): Promise<readonly { id: string }[]> }) => (await api.listTexts()).map((t) => t.id);

  it('is not kept when the author goes to another text', async () => {
    const { api, a, id, service, settle } = await newText();
    await service.open(a.id);
    await settle(80);
    expect(await ids(api)).not.toContain(id);
    expect(service.tabs().map((t) => t.id)).toEqual([a.id]);
  });

  it('is not kept when its tab is closed or the space is left', async () => {
    const closed = await newText();
    closed.service.close(closed.id);
    await closed.settle(80);
    expect(await ids(closed.api)).not.toContain(closed.id);

    byTestId(closed.el, 'new-text').click();
    await closed.settle(80);
    const id = closed.service.activeId()!;
    closed.fixture.destroy();
    await new Promise((r) => setTimeout(r, 80));
    expect(await ids(closed.api)).not.toContain(id);
  });

  it('is kept once it has a title', async () => {
    const { el, api, a, id, service, settle } = await newText();
    fill(byTestId(el, 'text-title'), 'Epilogue', 'change');
    await settle();
    await service.open(a.id);
    await settle(80);
    expect(await ids(api)).toContain(id);
  });

  it('is kept once something is written in it', async () => {
    const { api, a, id, service, controller, settle } = await newText();
    controller().editor.commands.insertContent('Words.');
    await service.open(a.id);
    await settle(80);
    expect(await ids(api)).toContain(id);
  });
});

describe('Writing: deleting a text', () => {
  const titles = async (api: { listTexts(): Promise<readonly { title: string }[]> }) => (await api.listTexts()).map((t) => t.title);

  it('does not turn the outline row red under its delete button', async () => {
    const { el } = await render();
    const [button] = allByTestId(el, 'outline-delete');
    expect(button!.closest('.deletable')).toBeNull();
  });

  /** Opens the outline entry at `index`, deletes it and confirms. */
  async function deleteOpen(page: Awaited<ReturnType<typeof render>>, index: number): Promise<string[]> {
    const { el, settle } = page;
    const names = () => allByTestId(el, 'outline-text').map((r) => r.querySelector('.outline-title')!.textContent!.trim());
    const before = names();
    allByTestId(el, 'outline-text')[index]!.click();
    await settle(80);
    allByTestId(el, 'outline-delete')[index]!.click();
    await settle();
    byTestId(el, 'text-delete-confirm').click();
    await settle(80);
    return before;
  }
  const count = (el: HTMLElement) => allByTestId(el, 'outline-text').length;
  const activeTitle = (service: WritingService) => service.activeTab()?.title;

  it('deletes the open text once confirmed, closes its tab and opens the next one', async () => {
    const page = await render();
    const { api, service, doc } = page;
    const before = await deleteOpen(page, 0);
    expect(await titles(api)).not.toContain(before[0]);
    expect(activeTitle(service)).toBe(before[1]);
    expect(service.tabs().map((t) => t.title)).toEqual([before[1]]);
    expect(doc()).toBe(`${before[1]} text.`);
    expect(TestBed.inject(Notifier).notices()).toEqual([]);
  });

  it('opens the previous text when the last one is deleted', async () => {
    const page = await render();
    const before = await deleteOpen(page, count(page.el) - 1);
    expect(activeTitle(page.service)).toBe(before.at(-2));
  });

  it('shows the writing home once the only text is deleted', async () => {
    const page = await render();
    const { el, service } = page;
    while (count(el) > 0) await deleteOpen(page, 0);
    expect(service.activeId()).toBeNull();
    expect(service.tabs()).toEqual([]);
    expect(byTestId(el, 'writing-empty')).toBeTruthy();
  });

  it('deletes from the list shown when nothing is open', async () => {
    const { el, api, settle } = await render({ open: 'none' });
    const row = allByTestId(el, 'text-choice').findIndex((c) => c.textContent!.includes('Beta'));
    allByTestId(el, 'choice-delete')[row]!.click();
    await settle();
    byTestId(el, 'text-delete-confirm').click();
    await settle(80);
    expect(await titles(api)).not.toContain('Beta');
    expect(allByTestId(el, 'text-choice').map((c) => c.textContent)).not.toContain('Beta');
  });
});

describe('Writing: continuous saving', () => {
  it('saves after a short pause, without a window or a button (writing.md)', async () => {
    const { api, a, controller, settle, service } = await render();
    controller().editor.commands.insertContentAt(controller().editor.state.doc.content.size - 1, ' Typed.');
    expect((await api.getText(a.id)).body).not.toContain('Typed.');
    await settle(900);
    expect((await api.getText(a.id)).body).toBe('Alpha text. Typed.\n');
    expect(service.saveState()).toBe('saved');
  });

  it('saves the notes next to the prose, in order of reference', async () => {
    const { api, a, controller, fixture, settle } = await render();
    controller().editor.commands.focus('end');
    controller().addNote('author');
    controller().setNoteText('n1', 'Check this');
    await fixture.componentInstance.flush();
    await settle();
    expect((await api.getText(a.id)).body).toBe('Alpha text.[^n1]\n\n[^n1]: {author todo} Check this\n');
  });

  it('does not save a text that was only opened', async () => {
    const { api, a, settle, controller } = await render();
    const saved = vi.spyOn(api, 'saveText');
    controller().refreshMargin();
    controller().refreshStats();
    await settle(900);
    expect(saved).not.toHaveBeenCalled();
    expect((await api.getText(a.id)).body).toBe('Alpha text.\n');
  });
});

describe('Writing: typography profile', () => {
  it('converts what is typed with the profile of the project', async () => {
    const h = await setupHarness({ project: true, routes });
    await h.api.setProjectProfile(FRENCH_PROFILE);
    const text = await h.api.createText({ title: 'T', body: '' });
    const fixture = TestBed.createComponent(Writing);
    fixture.componentRef.setInput('id', text.id);
    await fixture.whenStable();
    await new Promise((r) => setTimeout(r, 60));
    const editor = TestBed.inject(WritingService).controller()!.editor;
    for (const ch of "l'ami dit \"oui\"") {
      const { from, to } = editor.state.selection;
      editor.view.dispatch(editor.state.tr.insertText(ch, from, to));
    }
    expect(editor.getText()).toBe('l’ami dit « oui »'.replace('dit «', 'dit «'));
  });

  it('reapplies the profile on request and shows the converted text', async () => {
    const { api, a, settle, doc, el } = await render();
    await api.setProjectProfile(FRENCH_PROFILE);
    await api.saveText(a.id, 'Il dit "oui"...\n');
    TestBed.inject(WritingService).hooks!.reload();
    await settle();
    expect(doc()).toBe('Il dit "oui"...');
    await TestBed.inject(CommandRegistry).run('writing.profile.reapply');
    await settle();
    expect(doc()).toBe('Il dit « oui »…');
    expect(TestBed.inject(Notifier).notices().map((n) => n.key)).toContain('writing.profile.applied');
    expect(el.querySelector('.ProseMirror')!.textContent).toContain('«');
  });
});

describe('Writing: margin notes and comments', () => {
  it('adds a footnote from the keyboard command and puts the focus in its margin field', async () => {
    const { el, settle, registry } = await setup();
    await registry.run('writing.note.footnote');
    await settle();
    const items = allByTestId(el, 'margin-item');
    expect(items).toHaveLength(1);
    expect(items[0]!.dataset['kind']).toBe('footnote');
    expect(el.ownerDocument.activeElement).toBe(byTestId(el, 'margin-text'));
  });

  async function setup() {
    const r = await render();
    r.controller().editor.commands.setTextSelection(r.controller().editor.state.doc.content.size - 1);
    return { ...r, registry: TestBed.inject(CommandRegistry) };
  }

  it('edits the note from the margin, ticks it done, converts it and removes it', async () => {
    const { el, settle, registry, controller } = await setup();
    await registry.run('writing.note.author');
    await settle();
    fill(byTestId(el, 'margin-text'), 'Check the date');
    await settle();
    expect(controller().notes()[0]?.text).toBe('Check the date');
    byTestId<HTMLInputElement>(el, 'margin-done').click();
    await settle();
    expect(controller().notes()[0]?.flags).toEqual(['author', 'done']);
    expect(byTestId(el, 'margin-item').classList).toContain('done');
    byTestId(el, 'margin-convert').click();
    await settle();
    expect(byTestId(el, 'margin-item').dataset['kind']).toBe('footnote');
    byTestId(el, 'margin-remove').click();
    await settle();
    expect(allByTestId(el, 'margin-item')).toHaveLength(0);
    expect(controller().serialize()).toBe('Alpha text.\n');
  });

  it('comments a selected passage, and asks to select one first otherwise', async () => {
    const { el, settle, registry, controller } = await setup();
    await registry.run('writing.comment.add');
    expect(TestBed.inject(Notifier).notices().map((n) => n.key)).toEqual(['writing.select-first']);
    controller().editor.commands.setTextSelection({ from: 1, to: 6 });
    await registry.run('writing.comment.add');
    await settle();
    expect(byTestId(el, 'margin-item').dataset['kind']).toBe('comment');
    fill(byTestId(el, 'margin-text'), 'vague', 'change');
    await settle();
    expect(controller().serialize()).toBe('{==Alpha==}{>>vague<<} text.\n');
  });

  it('returns to the text with Escape from a margin field', async () => {
    const { el, settle, registry, controller } = await setup();
    await registry.run('writing.note.footnote');
    await settle();
    byTestId(el, 'margin-text').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await settle();
    expect(controller().editor.isFocused).toBe(true);
  });
});

describe('Writing: sheets (D70)', () => {
  it('links the selection to a sheet chosen by search, and opens it in the panel', async () => {
    const { el, settle, controller, service, api } = await render();
    await TestBed.inject(BibleStore).load();
    controller().editor.commands.setTextSelection({ from: 1, to: 6 });
    await TestBed.inject(CommandRegistry).run('writing.link.sheet');
    await settle();
    expect(service.dialog()).toBe('link');
    expect(document.activeElement).toBe(byTestId(el, 'link-search'));
    expect(allByTestId(el, 'link-result').length).toBe(4);
    fill(byTestId(el, 'link-search'), 'alice');
    await settle();
    expect(allByTestId(el, 'link-result')).toHaveLength(1);
    byTestId(el, 'link-search').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await settle();
    const alice = (await api.listSheets()).find((s) => s.title === 'Alice Martin')!;
    expect(controller().serialize()).toBe(`[Alpha](wyon:fiche/${alice.id}) text.\n`);
    expect(TestBed.inject(SheetPanelService).entries().map((e) => e.id)).toContain(alice.id);
    expect(service.dialog()).toBeNull();
  });

  it('closes the link window with Escape and moves in the results with the arrows', async () => {
    const { el, settle, service } = await render();
    await TestBed.inject(BibleStore).load();
    service.dialog.set('link');
    await settle();
    const input = byTestId(el, 'link-search');
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    await settle();
    expect(allByTestId(el, 'link-result')[1]!.classList).toContain('active');
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await settle();
    expect(service.dialog()).toBeNull();
  });

  it('creates a sheet from the selection, links the text to it and opens it on the side', async () => {
    const { fixture, el, settle, controller, api } = await render();
    controller().editor.commands.setTextSelection({ from: 1, to: 6 });
    await TestBed.inject(CommandRegistry).run('writing.sheet.create');
    await settle();
    expect((byTestId(el, 'new-sheet-title') as HTMLInputElement).value).toBe('Alpha');
    await chooseOption(fixture, el, 'new-sheet-type', 'place');
    byTestId(el, 'new-sheet-submit').click();
    await settle(60);
    const created = (await api.listSheets()).find((s) => s.title === 'Alpha')!;
    expect(created.type).toBe('place');
    expect(controller().serialize()).toBe(`[Alpha](wyon:fiche/${created.id}) text.\n`);
    expect(TestBed.inject(SheetPanelService).entries().map((e) => e.id)).toContain(created.id);
  });

  it('needs a selection to create a sheet', async () => {
    const { service, settle } = await render();
    await TestBed.inject(CommandRegistry).run('writing.sheet.create');
    await settle();
    expect(service.dialog()).toBeNull();
    expect(TestBed.inject(Notifier).notices().map((n) => n.key)).toEqual(['writing.select-first']);
  });

  it('shows the sheets linked to the text in the panel as soon as it opens (D53)', async () => {
    const h = await setupHarness({ project: true, routes });
    const alice = (await h.api.listSheets()).find((s) => s.title === 'Alice Martin')!;
    const text = await h.api.createText({ title: 'T', body: 'Elle.' });
    await h.api.updateText(text.id, { characters: [alice.id] });
    const fixture = TestBed.createComponent(Writing);
    fixture.componentRef.setInput('id', text.id);
    await fixture.whenStable();
    await new Promise((r) => setTimeout(r, 80));
    expect(TestBed.inject(SheetPanelService).entries().map((e) => e.id)).toEqual([alice.id]);
  });

  it('opens the sheet under the cursor, or says there is none', async () => {
    const { settle, controller, api } = await render();
    await TestBed.inject(BibleStore).load();
    const town = (await api.listSheets()).find((s) => s.title === 'Brindemer')!;
    await TestBed.inject(CommandRegistry).run('writing.sheet.open');
    expect(TestBed.inject(Notifier).notices().map((n) => n.key)).toEqual(['writing.sheet.no-link']);
    controller().editor.commands.setTextSelection({ from: 1, to: 6 });
    controller().linkSheet(town.id);
    controller().editor.commands.setTextSelection(3);
    await TestBed.inject(CommandRegistry).run('writing.sheet.open');
    await settle();
    expect(TestBed.inject(SheetPanelService).entries().map((e) => e.id)).toContain(town.id);
  });
});

describe('Writing: appearance (editor-appearance.md)', () => {
  it('is light, centred, justified and uses Inter by default', async () => {
    const { el } = await render();
    const section = byTestId(el, 'writing');
    expect(section.dataset['editorTheme']).toBe('paper');
    expect(section.classList).toContain('justify');
    expect(section.style.getPropertyValue('--editor-font')).toContain('Inter');
  });

  it('follows the application theme in auto mode, and a fixed theme otherwise', async () => {
    const { el, settle } = await render();
    const prefs = TestBed.inject(EditorPrefs);
    prefs.set({ theme: 'night' });
    await settle();
    expect(byTestId(el, 'writing').dataset['editorTheme']).toBe('night');
    prefs.set({ theme: 'auto' });
    document.documentElement.dataset['theme'] = 'dark';
    await settle();
    expect(byTestId(el, 'writing').dataset['editorTheme']).toBe('paper');
  });

  it('changes the font, size, line spacing, width and justification from the panel', async () => {
    const { fixture, el, settle } = await render();
    byTestId(el, 'appearance-toggle').click();
    await settle();
    await chooseOption(fixture, el, 'pref-font', 'inter');
    fill(byTestId(el, 'pref-size'), '24');
    fill(byTestId(el, 'pref-line'), '2');
    await chooseOption(fixture, el, 'pref-width', 'wide');
    await chooseOption(fixture, el, 'pref-theme', 'sepia');
    byTestId<HTMLInputElement>(el, 'pref-justify').click();
    await settle();
    const section = byTestId(el, 'writing');
    expect(section.style.getPropertyValue('--editor-font')).toContain('Inter');
    expect(section.style.getPropertyValue('--editor-size')).toBe('24px');
    expect(section.style.getPropertyValue('--editor-line')).toBe('2');
    expect(section.dataset['width']).toBe('wide');
    expect(section.dataset['editorTheme']).toBe('sepia');
    expect(section.classList).not.toContain('justify');
    expect(selectedValue(el, 'pref-font')).toBe('inter');
    expect(selectedValue(el, 'pref-width')).toBe('wide');
    expect(selectedValue(el, 'pref-theme')).toBe('sepia');
  });

  it('shows the settings in the side column, one panel at a time', async () => {
    const { el, settle } = await render();
    const shown = (): string[] => ['appearance', 'assist', 'outline'].filter((id) => el.querySelector(`[data-testid="${id}"]`));
    const click = async (id: string): Promise<void> => {
      byTestId(el, id).click();
      await settle();
    };
    await click('appearance-toggle');
    expect(shown()).toEqual(['appearance']);
    expect(byTestId(el, 'appearance-toggle').getAttribute('aria-pressed')).toBe('true');
    await click('assist-toggle');
    expect(shown()).toEqual(['assist']);
    await click('appearance-toggle');
    await click('outline-toggle');
    expect(shown()).toEqual(['outline']);
    await click('appearance-toggle');
    await click('appearance-toggle');
    expect(shown()).toEqual(['outline']);
  });

  it('shows the size and line spacing, and lets them be typed within their range', async () => {
    const { el, settle } = await render();
    byTestId(el, 'appearance-toggle').click();
    await settle();
    const size = byTestId<HTMLInputElement>(el, 'pref-size-value');
    const line = byTestId<HTMLInputElement>(el, 'pref-line-value');
    expect([size.value, line.value]).toEqual(['19', '1.7']);
    const enter = async (field: HTMLInputElement, value: string): Promise<void> => {
      fill(field, value, 'change');
      await settle();
    };
    await enter(size, '22');
    await enter(line, '2.1');
    expect(TestBed.inject(EditorPrefs).prefs()).toMatchObject({ size: 22, lineHeight: 2.1 });
    expect(byTestId<HTMLInputElement>(el, 'pref-size').value).toBe('22');
    await enter(size, '99');
    expect(size.value).toBe('30');
    await enter(size, '99');
    expect(size.value).toBe('30');
    await enter(size, '');
    expect(size.value).toBe('30');
  });

  it('changes the appearance from the palette commands', async () => {
    const { settle } = await render();
    const registry = TestBed.inject(CommandRegistry);
    const prefs = TestBed.inject(EditorPrefs);
    await registry.run('writing.theme.next');
    await registry.run('writing.font.next');
    await registry.run('writing.size.up');
    await registry.run('writing.width.next');
    await settle();
    expect(prefs.prefs()).toMatchObject({ theme: 'paper', font: 'atkinson', size: 20, width: 'wide' });
  });
});

describe('Writing: writing aids (assistance.md)', () => {
  const text = 'La route était longue. Sur la route, un chien. Une autre route. Il marchait lentement.';

  async function withAids() {
    const r = await render();
    await r.api.saveText(r.a.id, text);
    await TestBed.inject(WritingService).hooks!.reload();
    r.controller().refreshStats();
    return r;
  }

  it('lists close repetitions, marks them in the text and goes to each occurrence', async () => {
    const { el, settle, controller } = await withAids();
    byTestId(el, 'assist-toggle').click();
    await settle();
    const found = allByTestId(el, 'repetition');
    expect(found).toHaveLength(1);
    expect(found[0]!.textContent).toContain('route');
    expect(found[0]!.textContent).toContain('3 times');
    expect(el.querySelectorAll('.hl-repeat')).toHaveLength(3);
    found[0]!.click();
    const first = controller().editor.state.selection.from;
    found[0]!.click();
    expect(controller().editor.state.selection.from).toBeGreaterThan(first);
  });

  it('shows weak words only when asked, and each aid can be switched off', async () => {
    const { el, settle } = await withAids();
    byTestId(el, 'assist-toggle').click();
    await settle();
    expect(el.querySelector('[data-testid="weak-summary"]')).toBeNull();
    byTestId<HTMLInputElement>(el, 'assist-weak').click();
    await settle();
    expect(byTestId(el, 'weak-summary').textContent).toContain('1 adverb');
    expect(el.querySelectorAll('.hl-adverb')).toHaveLength(1);
    byTestId<HTMLInputElement>(el, 'assist-repetitions').click();
    await settle();
    expect(el.querySelectorAll('.hl-repeat')).toHaveLength(0);
    expect(el.querySelector('[data-testid="repetitions"]')).toBeNull();
  });

  it('shows a built-in tip at the right moment and lets the author dismiss it', async () => {
    const { el, api, a, settle } = await render();
    const sentence = (s: number): string => `${Array.from({ length: 30 }, (_, i) => `w${s}x${i}`).join(' ')}.`;
    await api.saveText(a.id, Array.from({ length: 4 }, (_, s) => sentence(s)).join(' '));
    await TestBed.inject(WritingService).hooks!.reload();
    TestBed.inject(WritingService).controller()!.refreshStats();
    byTestId(el, 'assist-toggle').click();
    await settle();
    const tips = allByTestId(el, 'tip');
    expect(tips).toHaveLength(1);
    expect(tips[0]!.textContent).toContain('Long sentences');
    byTestId(el, 'tip-dismiss').click();
    await settle();
    expect(allByTestId(el, 'tip')).toHaveLength(0);
    expect(byTestId(el, 'tips-empty')).toBeTruthy();
  });

  it('toggles the side list from the keyboard command', async () => {
    const { el, settle } = await render();
    expect(el.querySelector('[data-testid="assist"]')).toBeNull();
    await TestBed.inject(CommandRegistry).run('writing.assist.toggle');
    await settle();
    expect(byTestId(el, 'assist')).toBeTruthy();
  });
});

describe('Writing: right click and keyboard (D64, D70)', () => {
  it('opens a menu of the actions on the selected text, and runs one', async () => {
    const { el, settle, service, controller } = await render();
    controller().editor.commands.setTextSelection({ from: 1, to: 6 });
    byTestId(el, 'editor').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 40, clientY: 50 }));
    await settle();
    expect(allByTestId(el, 'menu-entry')).toHaveLength(5);
    allByTestId(el, 'menu-entry')[0]!.click();
    await settle();
    expect(service.dialog()).toBe('link');
    expect(el.querySelector('[data-testid="context-menu"]')).toBeNull();
  });

  it('leaves the right click to the shell, and keeps quiet on a misspelled word', async () => {
    const listeners = new Set<(request: ContextMenuRequest) => void>();
    const { el, settle } = await render({
      setup: (api) => void vi.spyOn(api, 'onContextMenu').mockImplementation((listener) => (listeners.add(listener), () => void listeners.delete(listener))),
    });
    const click = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 40, clientY: 50 });
    const rightClick = async (word: string) => {
      byTestId(el, 'editor').dispatchEvent(click);
      listeners.forEach((listener) => listener({ x: 0, y: 0, word, suggestions: [] }));
      await settle();
    };
    await rightClick('helo');
    expect(click.defaultPrevented).toBe(false);
    expect(el.querySelector('[data-testid="context-menu"]')).toBeNull();
    await rightClick('');
    const menu = byTestId(el, 'context-menu');
    expect([menu.style.left, menu.style.top]).toEqual(['40px', '50px']);
    // a right click elsewhere closes it
    listeners.forEach((listener) => listener({ x: 1, y: 1, word: '', suggestions: [] }));
    await settle();
    expect(el.querySelector('[data-testid="context-menu"]')).toBeNull();
  });

  it('runs the writing commands from their shortcuts', async () => {
    const { settle, service, controller } = await render();
    controller().editor.commands.focus('end');
    const registry = TestBed.inject(CommandRegistry);
    expect(registry.handleKey(new KeyboardEvent('keydown', { key: 'f', ctrlKey: true, altKey: true }))).toBe(true);
    await settle();
    expect(controller().margin()).toHaveLength(1);
    expect(registry.handleKey(new KeyboardEvent('keydown', { key: 'l', ctrlKey: true, altKey: true }))).toBe(true);
    await settle();
    expect(service.dialog()).toBe('link');
  });
});
