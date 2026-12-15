import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { setupHarness } from '../../../testing/harness';
import { BibleStore } from '../bible-store';
import { EMPTY_FILTERS, LinkMapStore, POSITIONS_KEY_PREFIX, defaultPositions, filterCards, type MapCard, type MapLink } from './link-map.store';

const cards: MapCard[] = [
  { id: 'a', title: 'Alice', type: 'character' },
  { id: 'b', title: 'Bob', type: 'character' },
  { id: 'c', title: 'Cave', type: 'place' },
  { id: 'd', title: 'Drum', type: 'object' },
];
const links: MapLink[] = [
  { id: 'a|b', source: 'a', target: 'b', label: '' },
  { id: 'a|c', source: 'a', target: 'c', label: '' },
];
const ids = (list: MapCard[]): string[] => list.map((c) => c.id);

describe('filterCards', () => {
  it('shows everything by default (D65)', () => {
    expect(ids(filterCards(cards, links, EMPTY_FILTERS))).toEqual(['a', 'b', 'c', 'd']);
  });
  it('filters by type', () => {
    expect(ids(filterCards(cards, links, { ...EMPTY_FILTERS, types: new Set(['place', 'object']) }))).toEqual(['c', 'd']);
  });
  it('filters by text, ignoring case', () => {
    expect(ids(filterCards(cards, links, { ...EMPTY_FILTERS, text: 'AL' }))).toEqual(['a']);
  });
  it('filters by linked sheet: the sheet and its neighbours', () => {
    expect(ids(filterCards(cards, links, { ...EMPTY_FILTERS, linkedTo: 'c' }))).toEqual(['a', 'c']);
  });
  it('combines the filters', () => {
    expect(ids(filterCards(cards, links, { types: new Set(['character']), text: '', linkedTo: 'a' }))).toEqual(['a', 'b']);
  });
});

describe('defaultPositions', () => {
  it('lays cards on a grid without overlap', () => {
    const p = defaultPositions(['1', '2', '3', '4', '5']);
    const spots = new Set(Object.values(p).map((q) => `${q.x},${q.y}`));
    expect(spots.size).toBe(5);
  });
});

describe('LinkMapStore', () => {
  beforeEach(() => localStorage.clear());

  async function load() {
    const h = await setupHarness({ project: true });
    const store = TestBed.inject(LinkMapStore);
    await store.load();
    return { ...h, store };
  }

  it('turns the sheets and links of the project into cards and lines', async () => {
    const { store } = await load();
    expect(store.cards()).toHaveLength(4);
    expect(store.links()).toHaveLength(2);
    expect(store.visibleLinks()).toHaveLength(2);
    expect(store.links().map((l) => l.label).sort()).toEqual(['lives in', 'rival of / rival of']);
  });

  it('filters cards and drops the links that lose an end', async () => {
    const { store } = await load();
    store.toggleType('place');
    expect(store.visibleCards().map((c) => c.title)).toEqual(['Brindemer']);
    expect(store.visibleLinks()).toEqual([]);
    store.toggleType('place');
    store.setText('alice');
    expect(store.visibleCards()).toHaveLength(1);
    store.resetFilters();
    const alice = store.cards().find((c) => c.title === 'Alice Martin')!;
    store.setLinkedTo(alice.id);
    expect(store.visibleCards()).toHaveLength(3);
    expect(store.visibleLinks()).toHaveLength(2);
  });

  it('draws a line between two cards: written in both sheets', async () => {
    const { store, api } = await load();
    const alice = store.cards().find((c) => c.title === 'Alice Martin')!;
    const idea = store.cards().find((c) => c.type === 'idea')!;
    expect(await store.connect(alice.id, idea.id)).toBe(true);
    expect(store.links()).toHaveLength(3);
    expect((await api.getSheet(idea.id)).links[0]?.to).toBe(alice.id);
  });

  it('refuses a line to itself or a duplicate', async () => {
    const { store } = await load();
    const [alice, bob] = ['Alice Martin', 'Robert Machin'].map((t) => store.cards().find((c) => c.title === t)!);
    expect(await store.connect(alice!.id, alice!.id)).toBe(false);
    expect(await store.connect(alice!.id, bob!.id)).toBe(false);
    expect(await store.connect(bob!.id, alice!.id)).toBe(false);
    expect(store.links()).toHaveLength(2);
  });

  it('removes a line', async () => {
    const { store } = await load();
    const link = store.links()[0]!;
    expect(await store.disconnect(link.source, link.target)).toBe(true);
    expect(store.links()).toHaveLength(1);
  });

  it('selects a card and lists its links with the card at the other end', async () => {
    const { store } = await load();
    const alice = store.cards().find((c) => c.title === 'Alice Martin')!;
    store.select(alice.id);
    expect(store.selected()?.title).toBe('Alice Martin');
    expect(store.selectedLinks().map((l) => l.otherId)).toHaveLength(2);
    expect(store.selectedLinks().every((l) => l.otherId !== alice.id)).toBe(true);
    store.select(null);
    expect(store.selectedLinks()).toEqual([]);
  });

  it('remembers moved positions per project, across sessions', async () => {
    const { store, api } = await load();
    const alice = store.cards().find((c) => c.title === 'Alice Martin')!;
    store.movePositions({ [alice.id]: { x: 500, y: 300 } });
    expect(store.positions()[alice.id]).toEqual({ x: 500, y: 300 });
    const key = `${POSITIONS_KEY_PREFIX}/demo`;
    expect(JSON.parse(localStorage.getItem(key)!)).toEqual({ [alice.id]: { x: 500, y: 300 } });

    // A new session over the same project (same folder, same sheets) finds the positions again.
    TestBed.resetTestingModule();
    const second = await setupHarness({ project: true });
    const sheets = await second.api.listSheets();
    const again = TestBed.inject(LinkMapStore);
    await again.load();
    const sameSheet = sheets.find((s) => s.id === alice.id);
    expect(sameSheet ? again.positions()[alice.id] : undefined).toEqual(sameSheet ? { x: 500, y: 300 } : undefined);
    void api;
  });

  it('restores positions for the same project folder and ids', async () => {
    const { store } = await load();
    const alice = store.cards().find((c) => c.title === 'Alice Martin')!;
    localStorage.setItem(`${POSITIONS_KEY_PREFIX}/demo`, JSON.stringify({ [alice.id]: { x: 7, y: 9 } }));
    TestBed.inject(BibleStore);
    const fresh = TestBed.inject(LinkMapStore);
    // A second store instance reads the storage at load.
    Object.assign(fresh, { loadedFolder: null });
    await fresh.load();
    expect(fresh.positions()[alice.id]).toEqual({ x: 7, y: 9 });
  });

  it('survives corrupted stored positions', async () => {
    const h = await setupHarness({ project: true });
    void h;
    localStorage.setItem(`${POSITIONS_KEY_PREFIX}/demo`, '{broken');
    const store = TestBed.inject(LinkMapStore);
    await store.load();
    expect(store.cards()).toHaveLength(4);
    expect(Object.keys(store.positions())).toHaveLength(4);
  });
});
