import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { allByTestId, byTestId } from '../../../testing/harness';
import { Tabs, type TabItem, type TabsVariant } from './tabs';

@Component({
  imports: [Tabs],
  template: `
    <wyon-tabs label="Views" [variant]="variant()" [items]="items()" [active]="active()" (picked)="active.set($event)" (closed)="closed.push($event)">
      <button type="button" data-testid="extra">+</button>
    </wyon-tabs>
  `,
})
class Host {
  readonly variant = signal<TabsVariant>('views');
  readonly active = signal<string | null>('a');
  readonly closed: string[] = [];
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
});
