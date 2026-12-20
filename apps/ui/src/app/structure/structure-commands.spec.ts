import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { setupHarness } from '../../testing/harness';
import { CommandRegistry, provideCommands } from '../core/commands/command-registry';
import { SPACES } from '../spaces';
import { StructureStore } from './structure-store';
import { structureCommands } from './structure-commands';

const routes = [{ path: 'structure', children: [] }, { path: 'writing/:id', children: [] }];

async function setup(project = true) {
  const h = await setupHarness({ project, routes, providers: [provideCommands(structureCommands)] });
  const registry = TestBed.inject(CommandRegistry);
  registry.init();
  const store = TestBed.inject(StructureStore);
  return { ...h, registry, store };
}

describe('structure space', () => {
  it('is a space of the application with its own navigation shortcut', async () => {
    expect(SPACES.find((s) => s.id === 'structure')).toMatchObject({ path: 'structure', requiresProject: true, placement: 'main' });
    const { registry } = await setup();
    expect(registry.shortcutOf('nav.structure')).toBe('Alt+5');
    expect(registry.shortcutOf('nav.writing')).toBe('Alt+6');
  });
});

describe('structure commands (D64)', () => {
  it('switches the view and goes to the space', async () => {
    const { registry, store } = await setup();
    await registry.run('structure.view.narrative');
    expect(store.view()).toBe('narrative');
    await new Promise((r) => setTimeout(r, 10));
    expect(TestBed.inject(Router).url).toBe('/structure');
    await registry.run('structure.view.chronology');
    expect(store.view()).toBe('chronology');
    await registry.run('structure.view.tree');
    expect(store.view()).toBe('tree');
  });

  it('is unavailable without a project', async () => {
    const closed = await setup(false);
    expect(closed.registry.available().some((c) => c.id.startsWith('structure.'))).toBe(false);
  });

  it('offers the plan commands only on the plan screen, and the move ones with a selection', async () => {
    const { registry } = await setup();
    expect(registry.available().some((c) => c.id === 'structure.new-text')).toBe(false);
    await TestBed.inject(Router).navigateByUrl('/structure');
    expect(registry.available().some((c) => c.id === 'structure.new-text')).toBe(true);
    expect(registry.available().some((c) => c.id === 'structure.move.up')).toBe(false);
  });

  it('creates nodes and moves the selection, the keyboard twin of drag and drop', async () => {
    const { registry, store, api } = await setup();
    await TestBed.inject(Router).navigateByUrl('/structure');
    await store.load();
    await registry.run('structure.new-section');
    const section = store.selectedId()!;
    expect(store.selected()).toMatchObject({ kind: 'section', title: 'New section' });
    await registry.run('structure.new-text');
    const text = store.selectedId()!;
    expect(store.plan()!.unplaced.map((t) => t.id)).toContain(text);
    await store.move(text, { parentId: section });
    await registry.run('structure.move.outdent');
    expect(store.rows().find((r) => r.node.id === text)?.parentId).toBeNull();
    await registry.run('structure.move.indent');
    expect(store.rows().find((r) => r.node.id === text)?.parentId).toBe(section);
    expect((await api.getPlan()).items.length).toBeGreaterThan(0);
    await registry.run('structure.open-text');
    await new Promise((r) => setTimeout(r, 10));
    expect(TestBed.inject(Router).url).toBe(`/writing/${text}`);
  });

  it('moves in time on the chronological strip', async () => {
    const { registry, store, api } = await setup();
    await TestBed.inject(Router).navigateByUrl('/structure');
    const a = await api.createText({ title: 'A' });
    const b = await api.createText({ title: 'B' });
    await api.setOrderRelation(a.id, 'before', b.id);
    await store.load();
    store.view.set('chronology');
    store.select(b.id);
    await registry.run('structure.move.up');
    const flat = store.timeline()!.columns.flat().map((i) => i.id);
    expect(flat.indexOf(b.id)).toBeLessThan(flat.indexOf(a.id));
  });
});
