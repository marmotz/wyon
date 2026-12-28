import '../../testing/dom-polyfills';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { describe, expect, it } from 'vitest';
import { setupHarness } from '../../testing/harness';
import { buildRoutes } from '../app.routes';
import { CommandRegistry, provideCommands } from '../core/commands/command-registry';
import { ProjectState } from '../core/project/project-state';
import { PALETTE_SOURCES, providePaletteSource } from '../shell/palette/palette.service';
import { SPACES } from '../spaces';
import { Versions } from '../versions/versions';
import { Writing } from './writing';
import { textPaletteSource, writingCommands } from './writing-commands';
import { WritingService } from './writing.service';

const routes = [{ path: 'writing/:id', children: [] }, { path: 'versions/:id', children: [] }];

async function setup(project = true) {
  const h = await setupHarness({ project, routes, providers: [provideCommands(writingCommands), providePaletteSource(textPaletteSource)] });
  const registry = TestBed.inject(CommandRegistry);
  registry.init();
  return { ...h, registry, service: TestBed.inject(WritingService) };
}

describe('writing commands (D64)', () => {
  it('gives every action of the writing space a palette entry, with shortcuts that do not collide', async () => {
    const { registry } = await setup();
    const writing = registry.all().filter((c) => c.id.startsWith('writing.'));
    expect(writing.map((c) => c.id)).toEqual(
      expect.arrayContaining([
        'writing.new-text', 'writing.close-tab', 'writing.tab.next', 'writing.tab.previous', 'writing.tab.move-right', 'writing.tab.move-left', 'writing.heading.1', 'writing.scene-break',
        'writing.note.footnote', 'writing.note.author', 'writing.comment.add', 'writing.link.sheet', 'writing.sheet.create',
        'writing.profile.reapply', 'writing.assist.toggle', 'writing.theme.next', 'writing.font.next',
      ]),
    );
    for (const command of registry.all()) {
      const combo = registry.shortcutOf(command.id);
      if (combo) expect(registry.conflictOf(combo, command.id), `${command.id} and ${registry.conflictOf(combo, command.id)?.id}`).toBeUndefined();
    }
    expect(registry.shortcutOf('writing.note.footnote')).toBe('Mod+Alt+F');
    expect(registry.shortcutOf('writing.new-text')).toBe('Mod+Alt+N');
  });

  it('leaves the keys Tiptap already handles to it, so a key never acts twice', async () => {
    const { registry } = await setup();
    expect(registry.shortcutOf('writing.bold')).toBeUndefined();
    expect(registry.shortcutOf('writing.italic')).toBeUndefined();
  });

  it('is unavailable without a project, and text commands without an open text', async () => {
    const closed = await setup(false);
    expect(closed.registry.available().some((c) => c.id.startsWith('writing.note'))).toBe(false);
    expect(closed.registry.available().some((c) => c.id === 'writing.new-text')).toBe(false);
  });

  it('offers the text commands only with a text open in an editor', async () => {
    const { registry, service, api } = await setup();
    const text = await api.createText({ title: 'T' });
    expect(registry.available().some((c) => c.id === 'writing.note.footnote')).toBe(false);
    expect(registry.available().some((c) => c.id === 'writing.new-text')).toBe(true);
    await service.open(text.id);
    service.controller.set({} as never);
    expect(registry.available().some((c) => c.id === 'writing.note.footnote')).toBe(true);
    expect(registry.available().some((c) => c.id === 'writing.close-tab')).toBe(true);
  });

  it('creates a text and goes to it, then moves between tabs and closes one', async () => {
    const { registry, service, api } = await setup();
    const a = await api.createText({ title: 'A' });
    await service.open(a.id);
    await registry.run('writing.new-text');
    expect(service.tabs()).toHaveLength(2);
    expect(TestBed.inject(Router).url).toBe(`/writing/${service.activeId()}`);
    const created = service.activeId();
    await registry.run('writing.tab.previous');
    expect(service.activeId()).toBe(a.id);
    await registry.run('writing.tab.next');
    expect(service.activeId()).toBe(created);
    service.controller.set({} as never);
    await registry.run('writing.close-tab');
    expect(service.tabs().map((t) => t.id)).toEqual([a.id]);
  });

  it('moves the current tab with Ctrl+Shift+PageDown / PageUp, only with several tabs', async () => {
    const { registry, service, api } = await setup();
    const a = await api.createText({ title: 'A' });
    await service.open(a.id);
    const isAvailable = () => registry.available().some((c) => c.id.startsWith('writing.tab.move'));
    expect(isAvailable()).toBe(false);
    const b = await api.createText({ title: 'B' });
    await service.open(b.id);
    expect(isAvailable()).toBe(true);
    expect(registry.shortcutOf('writing.tab.move-right')).toBe('Mod+Shift+PageDown');
    expect(registry.shortcutOf('writing.tab.move-left')).toBe('Mod+Shift+PageUp');
    const press = (key: string) => registry.handleKey(new KeyboardEvent('keydown', { key, ctrlKey: true, shiftKey: true }));
    expect(press('PageUp')).toBe(true);
    expect(service.tabs().map((t) => t.id)).toEqual([b.id, a.id]);
    expect(press('PageDown')).toBe(true);
    expect(service.tabs().map((t) => t.id)).toEqual([a.id, b.id]);
    expect(service.activeId()).toBe(b.id);
  });

  it('closes the active tab with Ctrl+W', async () => {
    const { registry, service, api } = await setup();
    const a = await api.createText({ title: 'A' });
    await service.open(a.id);
    const b = await api.createText({ title: 'B' });
    await service.open(b.id);
    service.controller.set({} as never);
    expect(registry.shortcutOf('writing.close-tab')).toBe('Mod+W');
    expect(registry.handleKey(new KeyboardEvent('keydown', { key: 'w', ctrlKey: true }))).toBe(true);
    expect(service.tabs().map((t) => t.id)).toEqual([a.id]);
  });

  it('leaves Ctrl+W alone outside the writing space and without an open tab', async () => {
    const { registry, service, api } = await setup();
    const ctrlW = () => registry.handleKey(new KeyboardEvent('keydown', { key: 'w', ctrlKey: true }));
    const isAvailable = () => registry.available().some((c) => c.id === 'writing.close-tab');

    // no tab, although an editor is on screen
    service.controller.set({} as never);
    expect(isAvailable()).toBe(false);
    expect(ctrlW()).toBe(false);

    // tabs kept in memory while the author is in another space: no editor on screen
    const a = await api.createText({ title: 'A' });
    await service.open(a.id);
    service.controller.set(null);
    expect(isAvailable()).toBe(false);
    expect(ctrlW()).toBe(false);
    expect(service.tabs().map((t) => t.id)).toEqual([a.id]);
  });

  it('opens the versions of the current text, after saving what is pending', async () => {
    const { registry, service, api } = await setup();
    const a = await api.createText({ title: 'A' });
    expect(registry.available().some((c) => c.id === 'writing.versions')).toBe(false);
    await service.open(a.id);
    let flushed = 0;
    service.hooks = { flush: async () => void flushed++, reload: async () => undefined };
    expect(registry.shortcutOf('writing.versions')).toBe('Mod+Alt+H');
    await registry.run('writing.versions');
    expect(flushed).toBe(1);
    expect(TestBed.inject(Router).url).toBe(`/versions/${a.id}`);
  });

  it('runs a command from its shortcut', async () => {
    const { registry, service, api } = await setup();
    const a = await api.createText({ title: 'A' });
    await service.open(a.id);
    const b = await api.createText({ title: 'B' });
    await service.open(b.id);
    expect(registry.handleKey(new KeyboardEvent('keydown', { key: 'PageUp', ctrlKey: true, altKey: true }))).toBe(true);
    expect(service.activeId()).toBe(a.id);
  });
});

describe('text palette source (D59)', () => {
  it('finds texts by a few letters, accents ignored, and opens one in the writing space', async () => {
    const { api, service } = await setup();
    await api.createText({ title: 'Chapitre Épique' });
    await api.createText({ title: 'Other' });
    const source = TestBed.inject(PALETTE_SOURCES)[0]!;
    expect(await source.search('')).toEqual([]);
    const hits = await source.search('epiq');
    expect(hits.map((h) => h.label)).toEqual(['Chapitre Épique']);
    expect(hits[0]!.hint).toBe('Text');
    await hits[0]!.run();
    expect(service.activeTab()?.title).toBe('Chapitre Épique');
    expect(TestBed.inject(Router).url).toBe(`/writing/${service.activeId()}`);
  });

  it('finds nothing while no project is open', async () => {
    const { api } = await setup();
    await api.createText({ title: 'Chapter' });
    await TestBed.inject(ProjectState).close();
    expect(await TestBed.inject(PALETTE_SOURCES)[0]!.search('chap')).toEqual([]);
  });
});

describe('writing route', () => {
  it('is a space of the application, the same screen with or without a text', async () => {
    expect(SPACES.find((s) => s.id === 'writing')).toMatchObject({ path: 'writing', requiresProject: true, placement: 'main' });
    const h = await setupHarness({ project: true, routes: buildRoutes(SPACES) });
    const text = await h.api.createText({ title: 'Routed' });
    const harness = await RouterTestingHarness.create();
    const first = await harness.navigateByUrl('/writing', Writing);
    expect(TestBed.inject(Router).url).toBe('/writing');
    const second = await harness.navigateByUrl(`/writing/${text.id}`, Writing);
    expect(second).toBe(first);
    await new Promise((r) => setTimeout(r, 60));
    expect(TestBed.inject(WritingService).activeId()).toBe(text.id);
  });

  it('keeps the open texts when the author goes to another space and comes back', async () => {
    const h = await setupHarness({ project: true, routes: buildRoutes(SPACES) });
    const text = await h.api.createText({ title: 'Kept' });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(`/writing/${text.id}`, Writing);
    await new Promise((r) => setTimeout(r, 60));
    await harness.navigateByUrl('/home');
    await harness.navigateByUrl('/writing');
    await new Promise((r) => setTimeout(r, 80));
    expect(TestBed.inject(WritingService).tabs().map((t) => t.title)).toEqual(['Kept']);
    expect(TestBed.inject(Router).url).toBe(`/writing/${text.id}`);
  });
});

describe('versions route', () => {
  it('is a space reached from a text, hidden from the navigation bar', () => {
    expect(SPACES.find((s) => s.id === 'versions')).toMatchObject({ path: 'versions', requiresProject: true, hidden: true, placement: 'footer' });
  });

  it('opens the history of a text from its id', async () => {
    const h = await setupHarness({ project: true, routes: buildRoutes(SPACES) });
    const text = await h.api.createText({ title: 'Routed' });
    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl(`/versions/${text.id}`, Versions);
    expect(page.textId()).toBe(text.id);
    const picker = await harness.navigateByUrl('/versions', Versions);
    expect(picker.textId()).toBeUndefined();
  });
});
