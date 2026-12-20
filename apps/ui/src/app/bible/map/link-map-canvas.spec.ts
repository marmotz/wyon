import { TestBed } from '@angular/core/testing';
import { beforeAll, describe, expect, it } from 'vitest';
import { setupHarness } from '../../../testing/harness';
import { LinkMapCanvas } from './link-map-canvas';
import { LinkMapStore } from './link-map.store';

/** jsdom has no layout engine and no ResizeObserver: Foblex only needs them to exist. */
class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

describe('LinkMapCanvas', () => {
  beforeAll(() => {
    (globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= ResizeObserverStub;
  });

  it('draws one Foblex node per visible card, and follows the filters', async () => {
    await setupHarness({ project: true });
    const store = TestBed.inject(LinkMapStore);
    await store.load();
    const fixture = TestBed.createComponent(LinkMapCanvas);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('.map-card')).toHaveLength(4);
    expect(el.querySelector('f-flow')).not.toBeNull();
    store.toggleType('character');
    await fixture.whenStable();
    expect(el.querySelectorAll('.map-card')).toHaveLength(2);
  });

  it('shows the type and the link count of a card, and highlights the lines of the selected one', async () => {
    await setupHarness({ project: true });
    const store = TestBed.inject(LinkMapStore);
    await store.load();
    const fixture = TestBed.createComponent(LinkMapCanvas);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const alice = store.cards().find((c) => c.title === 'Alice Martin')!;
    const card = el.querySelector(`[data-testid="map-card-${alice.id}"]`)!;
    expect(card.textContent).toContain('Character');
    expect(card.textContent).toContain('2 links');
    expect(el.querySelectorAll('f-connection.active')).toHaveLength(0);
    store.select(alice.id);
    await fixture.whenStable();
    expect(el.querySelectorAll('f-connection.active')).toHaveLength(2);
  });

  it('a click on a title selects the card; the body of the card is the connector', async () => {
    await setupHarness({ project: true });
    const store = TestBed.inject(LinkMapStore);
    await store.load();
    const fixture = TestBed.createComponent(LinkMapCanvas);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const card = el.querySelector('.map-card')!;
    (card.querySelector('.map-card-title') as HTMLElement).click();
    expect(store.selectedId()).not.toBeNull();
    expect(card.querySelector('.map-card-body')?.classList.contains('f-connector')).toBe(true);
  });

  it('records the new place of a moved card (handler of the Foblex move event)', async () => {
    await setupHarness({ project: true });
    const store = TestBed.inject(LinkMapStore);
    await store.load();
    const fixture = TestBed.createComponent(LinkMapCanvas);
    await fixture.whenStable();
    const id = store.cards()[0]!.id;
    (fixture.componentInstance as unknown as { onMoveNodes(e: unknown): void }).onMoveNodes({ nodes: [{ id, position: { x: 12, y: 34 } }] });
    expect(store.positions()[id]).toEqual({ x: 12, y: 34 });
  });

  it('a line drawn between two connectors creates a link; one without a target does not', async () => {
    await setupHarness({ project: true });
    const store = TestBed.inject(LinkMapStore);
    await store.load();
    const fixture = TestBed.createComponent(LinkMapCanvas);
    await fixture.whenStable();
    const idea = store.cards().find((c) => c.type === 'idea')!;
    const town = store.cards().find((c) => c.type === 'place')!;
    const host = fixture.componentInstance as unknown as { onCreateConnection(e: unknown): void };
    host.onCreateConnection({ sourceId: `c-${idea.id}`, targetId: undefined });
    await new Promise((r) => setTimeout(r, 20));
    expect(store.links()).toHaveLength(2);
    host.onCreateConnection({ sourceId: `c-${idea.id}`, targetId: `c-${town.id}` });
    await new Promise((r) => setTimeout(r, 30));
    expect(store.links()).toHaveLength(3);
  });
});
