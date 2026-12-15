import { TestBed } from '@angular/core/testing';
import { EMPTY_FILTERS } from './card.model';
import { POSITIONS_STORAGE_KEY, LinkMapStore, filterCards } from './link-map.store';
import { generateSampleData } from './sample-data';

describe('generateSampleData', () => {
  it('builds 200 cards and 300 unique links by default', () => {
    const { cards, links, positions } = generateSampleData();
    expect(cards).toHaveLength(200);
    expect(links).toHaveLength(300);
    expect(Object.keys(positions)).toHaveLength(200);
    const keys = new Set(links.map((l) => [l.source, l.target].sort().join('|')));
    expect(keys.size).toBe(300);
    expect(links.every((l) => l.source !== l.target)).toBe(true);
  });

  it('is deterministic', () => {
    expect(generateSampleData()).toEqual(generateSampleData());
  });
});

describe('filterCards', () => {
  const { cards, links } = generateSampleData(60, 80);

  it('returns everything with empty filters', () => {
    expect(filterCards(cards, links, EMPTY_FILTERS)).toHaveLength(60);
  });

  it('filters by type', () => {
    const result = filterCards(cards, links, { ...EMPTY_FILTERS, types: new Set(['place']) });
    expect(result.length).toBeGreaterThan(0);
    expect(result.every((c) => c.type === 'place')).toBe(true);
  });

  it('filters by text, case-insensitively', () => {
    const result = filterCards(cards, links, { ...EMPTY_FILTERS, text: 'ARIA' });
    expect(result.length).toBeGreaterThan(0);
    expect(result.every((c) => c.title.toLowerCase().includes('aria'))).toBe(true);
  });

  it('keeps the selected card and its direct neighbours', () => {
    const center = links[0].source;
    const result = filterCards(cards, links, { ...EMPTY_FILTERS, linkedTo: center });
    const expected = new Set([center]);
    for (const l of links) {
      if (l.source === center) expected.add(l.target);
      if (l.target === center) expected.add(l.source);
    }
    expect(new Set(result.map((c) => c.id))).toEqual(expected);
  });

  it('combines filters with AND', () => {
    const center = links[0].source;
    const result = filterCards(cards, links, { types: new Set(['place']), text: '', linkedTo: center });
    expect(result.every((c) => c.type === 'place')).toBe(true);
  });
});

describe('LinkMapStore', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.resetTestingModule();
  });

  it('hides links whose endpoints are filtered out', () => {
    const store = TestBed.inject(LinkMapStore);
    store.toggleType('place');
    const ids = store.visibleCardIds();
    expect(store.visibleLinks().every((l) => ids.has(l.source) && ids.has(l.target))).toBe(true);
    expect(store.visibleLinks().length).toBeLessThan(store.links().length);
  });

  it('adds a link once and refuses self links and duplicates', () => {
    const store = TestBed.inject(LinkMapStore);
    const before = store.links().length;
    const existing = store.links()[0];

    expect(store.addLink('card-0', 'card-0')).toBeNull();
    expect(store.addLink(existing.source, existing.target)).toBeNull();
    expect(store.addLink(existing.target, existing.source)).toBeNull();
    expect(store.links()).toHaveLength(before);

    const linked = new Set(store.links().flatMap((l) => [`${l.source}|${l.target}`, `${l.target}|${l.source}`]));
    const free = store.cards().flatMap((a) => store.cards().map((b) => [a.id, b.id] as const)).find(([a, b]) => a !== b && !linked.has(`${a}|${b}`))!;
    expect(store.addLink(free[0], free[1])).not.toBeNull();
    expect(store.links()).toHaveLength(before + 1);
  });

  it('removes a link', () => {
    const store = TestBed.inject(LinkMapStore);
    const before = store.links().length;
    store.removeLink(store.links()[0].id);
    expect(store.links()).toHaveLength(before - 1);
  });

  it('persists moved positions and restores them', () => {
    const store = TestBed.inject(LinkMapStore);
    store.movePositions({ 'card-3': { x: 999, y: 111 } });
    expect(JSON.parse(localStorage.getItem(POSITIONS_STORAGE_KEY)!)['card-3']).toEqual({ x: 999, y: 111 });

    TestBed.resetTestingModule();
    const restored = TestBed.inject(LinkMapStore);
    expect(restored.positions()['card-3']).toEqual({ x: 999, y: 111 });
  });

  it('falls back to the sample layout when storage is corrupted', () => {
    localStorage.setItem(POSITIONS_STORAGE_KEY, '{not json');
    const store = TestBed.inject(LinkMapStore);
    expect(Object.keys(store.positions())).toHaveLength(200);
  });
});
