import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { allByTestId, byTestId, fakeDataTransfer, fireDrag } from '../../../testing/harness';
import { Tabs, type TabItem, type TabsVariant } from './tabs';

@Component({
  imports: [Tabs],
  template: `
    <wyon-tabs label="Views" [variant]="variant()" [items]="items()" [active]="active()" [reorderable]="reorderable()" (moved)="moves.push($event)" (picked)="active.set($event)" (closed)="closed.push($event)">
      <button type="button" data-testid="extra">+</button>
    </wyon-tabs>
  `,
})
class Host {
  readonly variant = signal<TabsVariant>('views');
  readonly active = signal<string | null>('a');
  readonly closed: string[] = [];
  readonly reorderable = signal(false);
  readonly moves: { id: string; index: number }[] = [];
  readonly items = signal<readonly TabItem[]>(['a', 'b', 'c'].map((id) => ({ id, label: id.toUpperCase(), testId: `view-${id}`, closeLabel: `Close ${id}` })));
}

async function setup() {
  const fixture = TestBed.createComponent(Host);
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  const press = async (id: string, key: string, init: KeyboardEventInit = {}) => {
    byTestId(el, `view-${id}`).dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, ...init }));
    await fixture.whenStable();
  };
  return { fixture, el, host: fixture.componentInstance, press };
}

describe('wyon-tabs', () => {
  it('exposes a named tab list with the selected tab alone in the tab order', async () => {
    const { el, fixture } = await setup();
    const list = el.querySelector('[role="tablist"]')!;
    expect(list.getAttribute('aria-label')).toBe('Views');
    expect(allByTestId(el, 'tab-close')).toHaveLength(0);
    byTestId(el, 'view-b').click();
    await fixture.whenStable();
    const tabs = [...el.querySelectorAll('[role="tab"]')];
    expect(tabs.map((t) => t.getAttribute('aria-selected'))).toEqual(['false', 'true', 'false']);
    expect(tabs.map((t) => t.getAttribute('tabindex'))).toEqual(['-1', '0', '-1']);
    expect(list.lastElementChild?.getAttribute('data-testid')).toBe('extra');
  });

  it('moves and selects with the arrows, Home and End, wrapping around', async () => {
    const { el, host, press } = await setup();
    document.body.append(el);
    await press('a', 'ArrowLeft');
    expect(host.active()).toBe('c');
    expect(document.activeElement).toBe(byTestId(el, 'view-c'));
    await press('c', 'ArrowRight');
    expect(host.active()).toBe('a');
    await press('a', 'End');
    expect(host.active()).toBe('c');
    await press('c', 'Home');
    expect(host.active()).toBe('a');
    await press('a', 'ArrowRight', { altKey: true });
    expect(host.active()).toBe('a');
    el.remove();
  });

  it('closes a tab of the document bar and keeps a tab in the tab order with none selected', async () => {
    const { el, host, fixture } = await setup();
    host.variant.set('document');
    host.active.set(null);
    await fixture.whenStable();
    expect([...el.querySelectorAll('[role="tab"]')].map((t) => t.getAttribute('tabindex'))).toEqual(['0', '-1', '-1']);
    allByTestId(el, 'tab-close')[1]!.click();
    expect(host.closed).toEqual(['b']);
  });

  it('keeps the focus on a tab that changes place', async () => {
    const { el, host, fixture } = await setup();
    host.variant.set('document');
    await fixture.whenStable();
    document.body.append(el);
    const [a, b, c] = host.items() as [TabItem, TabItem, TabItem];
    // every tab, both ways: which DOM node the list moves depends on the change
    for (const focused of [a, b, c]) {
      for (const order of [[b, a, c], [a, c, b], [b, c, a], [c, a, b], [a, b, c]]) {
        const tab = byTestId(el, `view-${focused.id}`);
        tab.focus();
        host.items.set(order);
        await fixture.whenStable();
        expect(document.activeElement, `${focused.id} in ${order.map((item) => item.id).join('')}`).toBe(tab);
      }
    }
    el.remove();
  });

  describe('drag and drop', () => {
    async function documentBar(reorderable = true) {
      const ctx = await setup();
      ctx.host.variant.set('document');
      ctx.host.reorderable.set(reorderable);
      await ctx.fixture.whenStable();
      const tab = (id: string) => byTestId(ctx.el, `view-${id}`).parentElement!;
      return { ...ctx, tab };
    }

    it('drops a tab before or after another, according to the half hovered', async () => {
      const { el, host, fixture, tab } = await documentBar();
      expect(tab('a').getAttribute('draggable')).toBe('true');
      for (const [from, to, x, hint, index] of [
        ['a', 'c', 120, 'drop-before', 1],
        ['a', 'c', 180, 'drop-after', 2],
        ['c', 'a', 120, 'drop-before', 0],
        ['c', 'a', 180, 'drop-after', 1],
      ] as const) {
        const data = fakeDataTransfer();
        fireDrag(tab(from), 'dragstart', data);
        expect(fireDrag(tab(to), 'dragover', data, x).defaultPrevented).toBe(true);
        await fixture.whenStable();
        expect(tab(to).classList).toContain(hint);
        expect(el.querySelectorAll('.drop-before, .drop-after')).toHaveLength(1);
        expect(fireDrag(tab(to), 'drop', data, x).defaultPrevented).toBe(true);
        fireDrag(tab(from), 'dragend', data);
        await fixture.whenStable();
        expect(host.moves.at(-1)).toEqual({ id: from, index });
        expect(el.querySelector('.drop-before, .drop-after')).toBeNull();
      }
    });

    it('carries the tab under its own type, never as text', async () => {
      const { tab } = await documentBar();
      const data = fakeDataTransfer();
      fireDrag(tab('b'), 'dragstart', data);
      expect(data.types).toEqual(['application/x-wyon-tab']);
      expect(data.getData('application/x-wyon-tab')).toBe('b');
    });

    it('ignores other drags, a drop on the dragged tab and an unknown tab', async () => {
      const { el, host, fixture, tab } = await documentBar();
      const text = fakeDataTransfer();
      text.setData('text/plain', 'a');
      expect(fireDrag(tab('c'), 'dragover', text, 120).defaultPrevented).toBe(false);
      expect(fireDrag(tab('c'), 'drop', text, 120).defaultPrevented).toBe(false);

      const own = fakeDataTransfer();
      fireDrag(tab('a'), 'dragstart', own);
      expect(fireDrag(tab('a'), 'dragover', own, 180).defaultPrevented).toBe(false);
      fireDrag(tab('a'), 'drop', own, 180);

      const unknown = fakeDataTransfer();
      unknown.setData('application/x-wyon-tab', 'z');
      fireDrag(tab('c'), 'drop', unknown, 120);
      await fixture.whenStable();
      expect(host.moves).toEqual([]);
      expect(el.querySelector('.drop-before, .drop-after')).toBeNull();
    });

    it('removes the hint when the drag leaves the tab or ends', async () => {
      const { el, fixture, tab } = await documentBar();
      const data = fakeDataTransfer();
      fireDrag(tab('a'), 'dragstart', data);
      for (const [target, type] of [[tab('c'), 'dragleave'], [tab('a'), 'dragend']] as const) {
        fireDrag(tab('c'), 'dragover', data, 120);
        await fixture.whenStable();
        expect(tab('c').classList).toContain('drop-before');
        fireDrag(target, type, data);
        await fixture.whenStable();
        expect(el.querySelector('.drop-before, .drop-after')).toBeNull();
      }
    });

    it('does nothing unless reorderable', async () => {
      const { el, host, fixture, tab } = await documentBar(false);
      expect(tab('a').hasAttribute('draggable')).toBe(false);
      const data = fakeDataTransfer();
      fireDrag(tab('a'), 'dragstart', data);
      expect(data.types).toEqual([]);
      data.setData('application/x-wyon-tab', 'a');
      expect(fireDrag(tab('c'), 'dragover', data, 180).defaultPrevented).toBe(false);
      fireDrag(tab('c'), 'drop', data, 180);
      await fixture.whenStable();
      expect(el.querySelector('.drop-before, .drop-after')).toBeNull();
      expect(host.moves).toEqual([]);
    });
  });
});
