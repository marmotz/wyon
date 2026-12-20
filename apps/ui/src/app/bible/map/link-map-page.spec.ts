import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { SheetPanelService } from '../../shell/panel/sheet-panel.service';
import { allByTestId, byTestId, chooseOption, fill, selectedValue, setupHarness } from '../../../testing/harness';
import { LinkMapCanvas } from './link-map-canvas';
import { LinkMapPage } from './link-map-page';
import { LinkMapStore } from './link-map.store';

/** The canvas needs real layout (Foblex measures elements): the page is tested around a stand-in. */
@Component({ selector: 'wyon-link-map-canvas', template: '<div data-testid="canvas-stub"></div>' })
class CanvasStub {}

const wait = (ms = 25): Promise<void> => new Promise((r) => setTimeout(r, ms));

async function render() {
  TestBed.overrideComponent(LinkMapPage, { remove: { imports: [LinkMapCanvas] }, add: { imports: [CanvasStub] } });
  const h = await setupHarness({ project: true });
  const fixture = TestBed.createComponent(LinkMapPage);
  await fixture.whenStable();
  await wait();
  await fixture.whenStable();
  return { ...h, fixture, el: fixture.nativeElement as HTMLElement, store: TestBed.inject(LinkMapStore) };
}

describe('LinkMapPage', () => {
  it('shows the summary and one filter button per sheet type in use', async () => {
    const { el } = await render();
    expect(byTestId(el, 'map-summary').textContent).toContain('4 of 4 sheets, 2 links');
    expect(allByTestId(el, 'map-filter-character')).toHaveLength(1);
    expect(el.querySelector('[data-testid="map-filter-object"]')).toBeNull();
    expect(el.querySelector('[data-testid="map-filter-reset"]')).toBeNull();
  });

  it('filters by type, text and linked sheet, and resets', async () => {
    const { fixture, el, store } = await render();
    byTestId(el, 'map-filter-place').click();
    await fixture.whenStable();
    expect(byTestId(el, 'map-summary').textContent).toContain('1 of 4 sheets');
    byTestId(el, 'map-filter-reset').click();
    fill(byTestId(el, 'map-filter-text'), 'alice');
    await fixture.whenStable();
    expect(store.visibleCards()).toHaveLength(1);
    byTestId(el, 'map-filter-reset').click();
    const alice = store.cards().find((c) => c.title === 'Alice Martin')!;
    await chooseOption(fixture, el, 'map-filter-linked', alice.id);
    expect(selectedValue(el, 'map-filter-linked')).toBe(alice.id);
    expect(store.visibleCards()).toHaveLength(3);
  });

  it('says so when no card matches the filters', async () => {
    const { fixture, el } = await render();
    expect(el.querySelector('[data-testid="map-empty"]')).toBeNull();
    fill(byTestId(el, 'map-filter-text'), 'zzz');
    await fixture.whenStable();
    expect(byTestId(el, 'map-empty').textContent).toContain('No sheet matches');
  });

  it('inspects a selected card: links, removal, creation, panel', async () => {
    const { fixture, el, store } = await render();
    expect(el.querySelector('[data-testid="map-inspector"]')).toBeNull();
    const alice = store.cards().find((c) => c.title === 'Alice Martin')!;
    store.select(alice.id);
    await fixture.whenStable();
    expect(allByTestId(el, 'map-links')[0]!.querySelectorAll('li')).toHaveLength(2);
    const idea = store.cards().find((c) => c.type === 'idea')!;
    await chooseOption(fixture, el, 'map-link-to', idea.id);
    await wait();
    await fixture.whenStable();
    expect(allByTestId(el, 'map-links')[0]!.querySelectorAll('li')).toHaveLength(3);
    allByTestId(el, 'map-unlink')[0]!.click();
    await wait();
    await fixture.whenStable();
    expect(allByTestId(el, 'map-links')[0]!.querySelectorAll('li')).toHaveLength(2);
    byTestId(el, 'map-open-panel').click();
    expect(TestBed.inject(SheetPanelService).entries().map((e) => e.id)).toEqual([alice.id]);
    byTestId(el, 'map-only-linked').click();
    expect(store.filters().linkedTo).toBe(alice.id);
    byTestId(el, 'map-close').click();
    await fixture.whenStable();
    expect(el.querySelector('[data-testid="map-inspector"]')).toBeNull();
  });
});
