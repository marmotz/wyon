import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { BibleStore } from '../../bible/bible-store';
import { allByTestId, byTestId, fill, setupHarness } from '../../../testing/harness';
import { SheetPanel } from './sheet-panel';
import { SheetPanelService } from './sheet-panel.service';

async function render() {
  const { api } = await setupHarness({ project: true });
  await TestBed.inject(BibleStore).load(true);
  const fixture = TestBed.createComponent(SheetPanel);
  const panel = TestBed.inject(SheetPanelService);
  const sheets = await api.listSheets();
  return { fixture, panel, sheets, el: fixture.nativeElement as HTMLElement };
}

describe('SheetPanel', () => {
  beforeEach(() => localStorage.clear());

  it('has a full-width link map button before the title', async () => {
    const { fixture, el } = await render();
    await fixture.whenStable();
    const map = byTestId(el, 'panel-map') as HTMLAnchorElement;
    expect(map.getAttribute('href')).toBe('/bible/map');
    expect(map.textContent?.trim()).toBe('Link map');
    expect(map.querySelector('svg')).toBeTruthy();
    const title = el.querySelector('h2')!;
    expect(map.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('scrolls to the card of a followed link, even when it is already in the panel', async () => {
    const original = Element.prototype.scrollIntoView;
    const scrolled: (string | null)[] = [];
    Element.prototype.scrollIntoView = function (this: Element) {
      scrolled.push(this.getAttribute('data-testid'));
    };
    try {
      const { fixture, panel, sheets, el } = await render();
      const alice = sheets.find((s) => s.title === 'Alice Martin')!;
      const town = sheets.find((s) => s.title === 'Brindemer')!;
      panel.open(alice.id);
      panel.toggleCollapse(alice.id);
      await fixture.whenStable();
      await fixture.whenStable();
      const follow = () => allByTestId(byTestId(el, `panel-card-${alice.id}`), 'card-follow').find((f) => f.textContent?.includes('Brindemer'))!;
      scrolled.length = 0;
      follow().click();
      await fixture.whenStable();
      follow().click();
      await fixture.whenStable();
      expect(scrolled).toEqual([`panel-card-${town.id}`, `panel-card-${town.id}`]);
    } finally {
      Element.prototype.scrollIntoView = original;
    }
  });

  it('shows an empty state', async () => {
    const { fixture, el } = await render();
    await fixture.whenStable();
    expect(byTestId(el, 'panel-empty')).toBeTruthy();
  });

  it('shows the opened sheets with their filled fields and followable links', async () => {
    const { fixture, panel, sheets, el } = await render();
    const alice = sheets.find((s) => s.title === 'Alice Martin')!;
    panel.open(alice.id);
    panel.toggleCollapse(alice.id);
    await fixture.whenStable();
    await fixture.whenStable();
    const card = byTestId(el, `panel-card-${alice.id}`);
    expect(card.textContent).toContain('Alice Martin');
    expect(card.textContent).toContain('Protagonist');
    const follow = allByTestId(card, 'card-follow');
    expect(follow.map((f) => f.textContent?.trim())).toEqual(expect.arrayContaining(['Robert Machin', 'Brindemer']));
    expect(byTestId(card, 'card-links-title').textContent?.trim()).toBe('Links');
    follow.find((f) => f.textContent?.includes('Brindemer'))!.click();
    await fixture.whenStable();
    expect(panel.entries()).toHaveLength(2);
  });

  it('is read-only and shows only what is filled', async () => {
    const { fixture, panel, sheets, el } = await render();
    const alice = sheets.find((s) => s.title === 'Alice Martin')!;
    panel.open(alice.id);
    panel.toggleCollapse(alice.id);
    await fixture.whenStable();
    await fixture.whenStable();
    const card = byTestId(el, `panel-card-${alice.id}`);
    expect(card.querySelector('input, textarea, select')).toBeNull();
    const labels = [...card.querySelectorAll('dt')].map((d) => d.textContent?.trim());
    expect(labels.length).toBeGreaterThan(0);
    expect(card.querySelectorAll('dd').length).toBe(labels.length);
    expect([...card.querySelectorAll('dd')].every((d) => (d.textContent ?? '').trim() !== '')).toBe(true);
  });

  it('the collapse toggle is not a <button> (it would block dragging the header) and works with the keyboard', async () => {
    const { fixture, panel, sheets, el } = await render();
    panel.open(sheets[0]!.id);
    await fixture.whenStable();
    const toggle = byTestId(el, 'card-collapse');
    expect(toggle.tagName).not.toBe('BUTTON');
    expect(toggle.getAttribute('role')).toBe('button');
    toggle.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await fixture.whenStable();
    expect(panel.entries()[0]?.collapsed).toBe(false);
  });

  it('pin, collapse and close buttons drive the service', async () => {
    const { fixture, panel, sheets, el } = await render();
    panel.open(sheets[0]!.id);
    await fixture.whenStable();
    expect(byTestId(el, 'card-pin').getAttribute('aria-pressed')).toBe('false');
    byTestId(el, 'card-pin').click();
    await fixture.whenStable();
    expect(panel.entries()[0]?.pinned).toBe(true);
    expect(byTestId(el, 'card-pin').getAttribute('aria-pressed')).toBe('true');
    expect(byTestId(el, 'card-pin').getAttribute('aria-label')).toBe('Unpin');
    expect(el.querySelector('.sheet-card-body')).toBeNull();
    byTestId(el, 'card-collapse').click();
    await fixture.whenStable();
    expect(panel.entries()[0]?.collapsed).toBe(false);
    byTestId(el, 'card-collapse').click();
    await fixture.whenStable();
    expect(panel.entries()[0]?.collapsed).toBe(true);
    expect(el.querySelector('.sheet-card-body')).toBeNull();
    byTestId(el, 'card-close').click();
    await fixture.whenStable();
    expect(panel.entries()).toEqual([]);
  });

  it('has no move arrows, auto badge or text edit link, and edits through an icon link', async () => {
    const { fixture, panel, sheets, el } = await render();
    const alice = sheets.find((s) => s.title === 'Alice Martin')!;
    panel.setAutomatic([alice.id], 'ctx');
    await fixture.whenStable();
    await fixture.whenStable();
    const card = byTestId(el, `panel-card-${alice.id}`);
    expect(el.querySelector('[data-testid="card-up"], [data-testid="card-down"]')).toBeNull();
    expect(card.querySelector('.chip:not(.status):not(.tag)')).toBeNull();
    expect(card.textContent).not.toContain('auto');
    const edit = byTestId(card, 'card-edit');
    expect(edit.getAttribute('href')).toBe(`/bible/sheets/${alice.id}`);
    expect(edit.getAttribute('aria-label')).toBe('Edit the sheet');
    expect(byTestId(card, 'card-pin').querySelector('svg')).toBeTruthy();
  });

  it('shows the identity in the header, and a collapsed card has no body', async () => {
    const { fixture, panel, sheets, el } = await render();
    const alice = sheets.find((s) => s.title === 'Alice Martin')!;
    panel.open(alice.id);
    panel.toggleCollapse(alice.id);
    await fixture.whenStable();
    await fixture.whenStable();
    const card = byTestId(el, `panel-card-${alice.id}`);
    expect(byTestId(byTestId(card, 'card-collapse'), 'identity-name').textContent?.trim()).toBe('Alice Martin');
    expect(card.querySelector('.sheet-card-body')).toBeTruthy();
    byTestId(card, 'card-collapse').click();
    await fixture.whenStable();
    expect(card.querySelector('.sheet-card-body')).toBeNull();
    expect(byTestId(card, 'identity-name')).toBeTruthy();
  });

  it('opens a sheet found by its title', async () => {
    const { fixture, panel, sheets, el } = await render();
    await fixture.whenStable();
    fill(byTestId(el, 'panel-search'), 'brind');
    await fixture.whenStable();
    const suggestion = byTestId(el, 'panel-suggestion');
    expect(suggestion.textContent).toContain('Brindemer');
    expect(byTestId(suggestion, 'suggestion-match').textContent).toBe('Brind');
    expect(byTestId(el, 'panel-suggestions').getAttribute('role')).toBe('listbox');
    suggestion.click();
    await fixture.whenStable();
    expect(panel.entries().map((e) => e.id)).toEqual([sheets.find((s) => s.title === 'Brindemer')!.id]);
  });

  it('has a toggle-all button, only when cards are open, with the same icon and text as the sheet list', async () => {
    const { fixture, panel, sheets, el } = await render();
    await fixture.whenStable();
    expect(el.querySelector('[data-testid="panel-toggle-all"]')).toBeNull();
    panel.open(sheets[0]!.id);
    panel.open(sheets[1]!.id);
    panel.toggleAll();
    await fixture.whenStable();
    const toggle = byTestId(el, 'panel-toggle-all');
    expect(toggle.textContent?.trim()).toBe('Collapse all');
    expect(toggle.querySelector('[data-testid="icon-collapse-all"]')).toBeTruthy();
    toggle.click();
    await fixture.whenStable();
    expect(panel.entries().every((e) => e.collapsed)).toBe(true);
    expect(toggle.textContent?.trim()).toBe('Expand all');
    expect(toggle.querySelector('[data-testid="icon-expand-all"]')).toBeTruthy();
    toggle.click();
    await fixture.whenStable();
    expect(panel.entries().every((e) => !e.collapsed)).toBe(true);
  });

  it('has no close button: the panel is shown and hidden from the layout toggle', async () => {
    const { fixture, panel, el } = await render();
    panel.show();
    await fixture.whenStable();
    expect(el.querySelector('[data-testid="panel-hide"]')).toBeNull();
    expect(panel.visible()).toBe(true);
  });
  describe('drag and drop', () => {
    function fire(target: Element, type: string, clientY = 0): Event {
      const event = new Event(type, { bubbles: true, cancelable: true });
      Object.assign(event, { clientY, dataTransfer: null });
      target.dispatchEvent(event);
      return event;
    }
    function layout(el: HTMLElement, id: string): HTMLElement {
      const card = byTestId(el, `panel-card-${id}`);
      card.getBoundingClientRect = () => ({ top: 100, height: 100, bottom: 200, left: 0, right: 0, width: 0, x: 0, y: 100, toJSON: () => ({}) });
      return card;
    }
    async function three() {
      const ctx = await render();
      const ids = ctx.sheets.slice(0, 3).map((s) => s.id);
      ids.forEach((id) => ctx.panel.open(id));
      await ctx.fixture.whenStable();
      return { ...ctx, ids };
    }

    it('only the header is draggable', async () => {
      const { el, ids } = await three();
      const card = byTestId(el, `panel-card-${ids[0]}`);
      expect(byTestId(card, 'card-head').getAttribute('draggable')).toBe('true');
      expect(card.getAttribute('draggable')).toBeNull();
    });

    it('drops a card on another one: after it when moving down, before it when moving up, with an accent hint', async () => {
      const { fixture, panel, el, ids } = await three();
      const [a, b, c] = ids as [string, string, string];
      fire(byTestId(byTestId(el, `panel-card-${a}`), 'card-head'), 'dragstart');
      const target = layout(el, c);
      fire(target, 'dragover', 120);
      await fixture.whenStable();
      expect(target.classList.contains('drop-after')).toBe(true);
      expect(byTestId(el, `panel-card-${a}`).classList.contains('dragging')).toBe(true);
      fire(target, 'drop', 120);
      await fixture.whenStable();
      expect(panel.entries().map((e) => e.id)).toEqual([b, c, a]);
      expect(el.querySelector('.drop-before, .drop-after, .dragging')).toBeNull();

      fire(byTestId(byTestId(el, `panel-card-${a}`), 'card-head'), 'dragstart');
      const up = layout(el, b);
      fire(up, 'dragover', 180);
      await fixture.whenStable();
      expect(up.classList.contains('drop-before')).toBe(true);
      fire(up, 'drop', 180);
      await fixture.whenStable();
      expect(panel.entries().map((e) => e.id)).toEqual([a, b, c]);
    });

    it('dropping in the panel outside any card sends the card to the end (or the start when above)', async () => {
      const { fixture, panel, el, ids } = await three();
      const [a, b, c] = ids as [string, string, string];
      const section = byTestId(el, 'sheet-panel');
      const mockFirstCardTop = () => {
        section.querySelector('wyon-sheet-card')!.getBoundingClientRect = () => ({ top: 100, height: 50, bottom: 150, left: 0, right: 0, width: 0, x: 0, y: 100, toJSON: () => ({}) });
      };
      mockFirstCardTop();
      fire(byTestId(byTestId(el, `panel-card-${a}`), 'card-head'), 'dragstart');
      expect(fire(section, 'dragover', 900).defaultPrevented).toBe(true);
      fire(section, 'drop', 900);
      await fixture.whenStable();
      expect(panel.entries().map((e) => e.id)).toEqual([b, c, a]);

      mockFirstCardTop();
      fire(byTestId(byTestId(el, `panel-card-${a}`), 'card-head'), 'dragstart');
      fire(section, 'dragover', 10);
      fire(section, 'drop', 10);
      await fixture.whenStable();
      expect(panel.entries().map((e) => e.id)).toEqual([a, b, c]);
    });

    it('shows no indicator when nothing would move (back over the dragged card, or already at that end)', async () => {
      const { fixture, el, ids } = await three();
      const [a, b] = ids as [string, string, string];
      const section = byTestId(el, 'sheet-panel');
      section.querySelector('wyon-sheet-card')!.getBoundingClientRect = () => ({ top: 100, height: 50, bottom: 150, left: 0, right: 0, width: 0, x: 0, y: 100, toJSON: () => ({}) });
      fire(byTestId(byTestId(el, `panel-card-${a}`), 'card-head'), 'dragstart');
      fire(layout(el, b), 'dragover', 120);
      await fixture.whenStable();
      expect(el.querySelectorAll('.drop-before, .drop-after').length).toBe(1);
      fire(layout(el, a), 'dragover', 120);
      await fixture.whenStable();
      expect(el.querySelector('.drop-before, .drop-after')).toBeNull();
      fire(section, 'dragover', 10);
      await fixture.whenStable();
      expect(el.querySelector('.drop-before, .drop-after')).toBeNull();
    });

    it('ignores a drop on itself or without a drag', async () => {
      const { fixture, panel, el, ids } = await three();
      const before = panel.entries().map((e) => e.id);
      const first = layout(el, ids[0]!);
      fire(byTestId(first, 'card-head'), 'dragstart');
      expect(fire(first, 'dragover', 120).defaultPrevented).toBe(false);
      fire(first, 'drop', 120);
      fire(byTestId(first, 'card-head'), 'dragend');
      const last = layout(el, ids[2]!);
      fire(last, 'dragover', 120);
      fire(last, 'drop', 120);
      await fixture.whenStable();
      expect(panel.entries().map((e) => e.id)).toEqual(before);
    });

    it('a drag that ends clears the hint', async () => {
      const { fixture, el, ids } = await three();
      fire(byTestId(byTestId(el, `panel-card-${ids[0]}`), 'card-head'), 'dragstart');
      const target = layout(el, ids[1]!);
      fire(target, 'dragover', 120);
      await fixture.whenStable();
      expect(target.classList.contains('drop-after')).toBe(true);
      fire(byTestId(byTestId(el, `panel-card-${ids[0]}`), 'card-head'), 'dragend');
      await fixture.whenStable();
      expect(el.querySelector('.drop-before, .drop-after')).toBeNull();
    });
  });
});
