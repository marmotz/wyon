import { TestBed } from '@angular/core/testing';
import type { WyonApi } from '@wyon/core';
import { describe, expect, it } from 'vitest';
import { setupHarness } from '../../testing/harness';
import { StructureStore } from './structure-store';

/** Plan: Part (section) [ Alpha, Beta ], Gamma, plus the demo text "Chapter 1" at the root first. */
async function scene() {
  const h = await setupHarness({ project: true });
  const api: WyonApi = h.api;
  const part = await api.createSection({ title: 'Part' });
  const alpha = await api.createText({ title: 'Alpha', parentId: part.id });
  const beta = await api.createText({ title: 'Beta', parentId: part.id });
  const gamma = await api.createText({ title: 'Gamma' });
  const store = TestBed.inject(StructureStore);
  await store.load();
  const chapter = (await api.listTexts()).find((t) => t.title === 'Chapter 1')!;
  return { api, store, part, alpha, beta, gamma, chapter };
}

const titles = (store: StructureStore): string[] => store.rows().map((r) => r.node.title);

describe('StructureStore', () => {
  it('loads the plan, the chronology and the texts, with both orders', async () => {
    const { store } = await scene();
    expect(titles(store)).toEqual(['Chapter 1', 'Part', 'Alpha', 'Beta', 'Gamma']);
    expect(store.narrativeIds()).toHaveLength(4);
    expect([...store.timeline()!.columns.flat(), ...store.timeline()!.undated]).toHaveLength(4);
    expect(Object.keys(store.details())).toHaveLength(4);
    expect(store.loaded()).toBe(true);
  });

  it('hides the children of a folded section', async () => {
    const { store, part } = await scene();
    store.toggleCollapsed(part.id);
    expect(titles(store)).toEqual(['Chapter 1', 'Part', 'Gamma']);
    store.toggleCollapsed(part.id);
    expect(titles(store)).toHaveLength(5);
  });

  it('creates a section where the selection is, and a text outside the plan', async () => {
    const { store, part, alpha } = await scene();
    store.select(part.id);
    const loose = await store.createText();
    expect(store.plan()!.unplaced.map((t) => t.id)).toContain(loose);
    store.select(alpha.id);
    const next = await store.createSection('Sub');
    const placed = store.rows().find((r) => r.node.id === next)!;
    expect(placed.parentId).toBe(part.id);
    expect(store.selectedId()).toBe(next);
  });

  it('renames a section and a text', async () => {
    const { store, part, alpha } = await scene();
    await store.renameNode(part.id, 'Book one');
    await store.renameNode(alpha.id, 'Prologue');
    expect(titles(store)).toContain('Book one');
    expect(titles(store)).toContain('Prologue');
    expect(store.details()[alpha.id]?.title).toBe('Prologue');
  });

  it('moves by drop and by keyboard step, and refuses a section into itself', async () => {
    const { store, part, alpha, gamma } = await scene();
    expect(await store.drop(gamma.id, alpha.id, 'before')).toBe(true);
    expect(titles(store)).toEqual(['Chapter 1', 'Part', 'Gamma', 'Alpha', 'Beta']);
    expect(await store.step(gamma.id, 'down')).toBe(true);
    expect(titles(store)).toEqual(['Chapter 1', 'Part', 'Alpha', 'Gamma', 'Beta']);
    expect(await store.step(gamma.id, 'outdent')).toBe(true);
    expect(store.rows().find((r) => r.node.id === gamma.id)?.parentId).toBeNull();
    expect(await store.drop(part.id, part.id, 'inside')).toBe(false);
    expect(await store.step(part.id, 'up')).toBe(true);
    expect(store.rows()[0]?.node.id).toBe(part.id);
  });

  it('removes a section keeping its content, and takes a text out of the plan', async () => {
    const { store, part, alpha } = await scene();
    store.select(part.id);
    await store.removeSection(part.id);
    expect(titles(store)).toEqual(['Chapter 1', 'Alpha', 'Beta', 'Gamma']);
    expect(store.selectedId()).toBeNull();
    await store.detachText(alpha.id);
    expect(titles(store)).not.toContain('Alpha');
    expect(store.plan()?.unplaced.map((t) => t.title)).toEqual(['Alpha']);
    expect(await store.move(alpha.id, { parentId: null })).toBe(true);
    expect(store.plan()?.unplaced).toEqual([]);
  });

  it('keeps arcs as tags on texts: join, list in narrative order, rename, leave, delete', async () => {
    const { store, alpha, beta, gamma, api } = await scene();
    await store.addToArc(gamma.id, 'Revenge');
    await store.addToArc(alpha.id, 'Revenge');
    await store.addToArc(beta.id, 'Love');
    expect(store.arcs()).toEqual([
      { name: 'Love', textIds: [beta.id] },
      { name: 'Revenge', textIds: [alpha.id, gamma.id] },
    ]);
    expect((await api.getText(alpha.id)).tags).toContain('arc:Revenge');
    await store.renameArc('Revenge', 'Vengeance');
    expect(store.arcs().map((a) => a.name)).toEqual(['Love', 'Vengeance']);
    await store.removeFromArc(gamma.id, 'Vengeance');
    expect(store.arcs().find((a) => a.name === 'Vengeance')?.textIds).toEqual([alpha.id]);
    await store.deleteArc('Love');
    expect(store.arcs().map((a) => a.name)).toEqual(['Vengeance']);
    expect(store.arcsOfText(alpha.id)).toEqual(['Vengeance']);
  });

  it('merges two arcs when one is renamed onto the other', async () => {
    const { store, alpha, beta } = await scene();
    await store.addToArc(alpha.id, 'A');
    await store.addToArc(beta.id, 'B');
    await store.renameArc('A', 'B');
    expect(store.arcs()).toEqual([{ name: 'B', textIds: [alpha.id, beta.id] }]);
  });

  it('places in the chronology, writing the relation on both sides, and steps by column', async () => {
    const { store, api, alpha, beta, gamma } = await scene();
    await store.setOrderRelation(alpha.id, 'before', beta.id);
    await store.setOrderRelation(beta.id, 'before', gamma.id);
    const order = (): string[] => store.timeline()!.columns.flat().map((i) => i.id);
    expect(order().indexOf(alpha.id)).toBeLessThan(order().indexOf(beta.id));
    expect((await api.getText(beta.id)).after).toContain(alpha.id);
    expect(await store.stepChronology(gamma.id, -1)).toBe(true);
    expect(order().indexOf(gamma.id)).toBeLessThan(order().indexOf(beta.id));
    expect(await store.stepChronology(gamma.id, -1)).toBe(true);
    expect(order().indexOf(gamma.id)).toBeLessThan(order().indexOf(alpha.id));
    expect(await store.stepChronology(gamma.id, -1)).toBe(false);
    await store.placeInChronology(alpha.id, null, gamma.id);
    expect(order().indexOf(alpha.id)).toBeLessThan(order().indexOf(gamma.id));
  });

  it('forgets the previous project when another one opens', async () => {
    const { store } = await scene();
    expect(store.loaded()).toBe(true);
    const { ProjectState } = await import('../core/project/project-state');
    const state = TestBed.inject(ProjectState);
    await state.close();
    await new Promise((r) => setTimeout(r, 0));
    TestBed.tick();
    expect(store.loaded()).toBe(false);
    expect(store.plan()).toBeNull();
  });
});
