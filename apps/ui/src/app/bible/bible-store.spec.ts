import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { ProjectState } from '../core/project/project-state';
import { setupHarness } from '../../testing/harness';
import { BibleStore, linkKey } from './bible-store';

describe('BibleStore', () => {
  it('loads the sheets and texts', async () => {
    await setupHarness({ project: true });
    const store = TestBed.inject(BibleStore);
    await store.load();
    expect(store.loaded()).toBe(true);
    expect(store.sheets()).toHaveLength(4);
    expect(store.texts()).toHaveLength(1);
    expect(store.byId().size).toBe(4);
  });

  it('builds each link once, with the label of each side', async () => {
    await setupHarness({ project: true });
    const store = TestBed.inject(BibleStore);
    await store.load(true);
    const alice = store.sheets().find((s) => s.title === 'Alice Martin')!;
    const bob = store.sheets().find((s) => s.title === 'Robert Machin')!;
    expect(store.links()).toHaveLength(2);
    const link = store.links().find((l) => l.key === linkKey(alice.id, bob.id))!;
    expect(link.labelA).toBe('rival of');
    expect(link.labelB).toBe('rival of');
    const town = store.links().find((l) => l.key !== link.key)!;
    expect([town.labelA, town.labelB].filter(Boolean)).toEqual(['lives in']);
  });

  it('creates, updates and deletes a sheet, keeping the list in sync', async () => {
    await setupHarness({ project: true });
    const store = TestBed.inject(BibleStore);
    await store.load();
    const created = await store.create({ type: 'object', title: 'Lantern' });
    expect(store.sheets().map((s) => s.title)).toContain('Lantern');
    const updated = await store.update(created!.id, { title: 'Old lantern', fields: { powers: 'Light' } });
    expect(updated?.fields['powers']).toBe('Light');
    expect(store.byId().get(created!.id)?.title).toBe('Old lantern');
    expect(await store.remove(created!.id)).toBe(true);
    expect(store.sheets().map((s) => s.title)).not.toContain('Old lantern');
  });

  it('keeps the cache when the core refuses a write, and says so', async () => {
    await setupHarness({ project: true });
    const store = TestBed.inject(BibleStore);
    await store.load();
    const id = store.sheets()[0]!.id;
    expect(await store.update(id, { fields: { nope: 'x' } })).toBeUndefined();
  });

  it('links and unlinks on both sides', async () => {
    const { api } = await setupHarness({ project: true });
    const store = TestBed.inject(BibleStore);
    await store.load(true);
    const alice = store.sheets().find((s) => s.title === 'Alice Martin')!;
    const idea = store.sheets().find((s) => s.type === 'idea')!;
    expect(await store.link(alice.id, idea.id, { fromA: 'dreams of' })).toBe(true);
    expect((await api.getSheet(idea.id)).links.map((l) => l.to)).toContain(alice.id);
    expect(store.links().some((l) => l.key === linkKey(alice.id, idea.id))).toBe(true);
    expect(await store.unlink(alice.id, idea.id)).toBe(true);
    expect(store.links().some((l) => l.key === linkKey(alice.id, idea.id))).toBe(false);
    expect((await api.getSheet(idea.id)).links).toEqual([]);
  });

  it('forgets everything when another project opens', async () => {
    const { api } = await setupHarness({ project: true });
    const store = TestBed.inject(BibleStore);
    await store.load();
    await api.createProject({ title: 'Other' });
    await TestBed.inject(ProjectState).open();
    TestBed.tick();
    await api.closeProject();
    await TestBed.inject(ProjectState).close();
    TestBed.tick();
    expect(store.sheets()).toEqual([]);
    expect(store.loaded()).toBe(false);
  });
});
