import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { byTestId, setupHarness } from '../../../testing/harness';
import { SelectShell, type ShellItem } from './select-shell';

const ITEMS: ShellItem[] = [
  { id: 'x', label: 'Xylophone' },
  { id: 'y', label: 'Yak' },
];

@Component({
  imports: [SelectShell],
  template: `
    <ng-template #face>face</ng-template>
    <ng-template #opt let-item>opt-{{ item.label }}</ng-template>
    <wyon-select-shell testId="s" [items]="items" [value]="value()" [triggerTemplate]="face" [optionTemplate]="opt" (chosen)="chosen.push($event)" />
    <wyon-select-shell testId="m" [items]="items" [multiple]="true" [selection]="selection" [bare]="true" [triggerTemplate]="face" [optionTemplate]="opt" (chosen)="chosen.push($event)" />
  `,
})
class Host {
  readonly items = ITEMS;
  readonly value = signal('y');
  readonly selection = new Set(['x']);
  readonly chosen: string[] = [];
}

@Component({
  imports: [SelectShell],
  template: `
    <ng-template #face>face</ng-template>
    <ng-template #opt let-item>{{ item.label }}</ng-template>
    <div #box></div>
    <wyon-select-shell testId="a" [items]="items" [anchor]="box" [triggerTemplate]="face" [optionTemplate]="opt" />
  `,
})
class Anchored {
  readonly items = ITEMS;
}

async function render() {
  await setupHarness();
  const fixture = TestBed.createComponent(Host);
  await fixture.whenStable();
  return { fixture, host: fixture.componentInstance, el: fixture.nativeElement as HTMLElement };
}

afterEach(() => {
  delete (HTMLElement.prototype as { showPopover?: unknown }).showPopover;
  delete (HTMLElement.prototype as { hidePopover?: unknown }).hidePopover;
});

describe('SelectShell', () => {
  it('renders the templates of its parent and starts the keyboard on the chosen item', async () => {
    const { fixture, el } = await render();
    expect(byTestId(el, 's').textContent).toContain('face');
    byTestId(el, 's').click();
    await fixture.whenStable();
    expect(byTestId(el, 's-x').textContent).toContain('opt-Xylophone');
    expect(byTestId(el, 's-y').classList.contains('active')).toBe(true);
    expect(byTestId(el, 's-y').getAttribute('aria-selected')).toBe('true');
  });

  it('shows the list as a popover when the browser supports it, and reopens only after it was dismissed', async () => {
    const show = vi.fn();
    (HTMLElement.prototype as { showPopover?: unknown }).showPopover = show;
    const { fixture, el } = await render();
    byTestId(el, 's').click();
    await fixture.whenStable();
    expect(show).toHaveBeenCalledOnce();
    // The browser light-dismisses the popover on the pointer press, then the click reaches the trigger.
    el.querySelector('[role="listbox"]')!.dispatchEvent(Object.assign(new Event('toggle'), { newState: 'closed' }));
    byTestId(el, 's').click();
    await fixture.whenStable();
    expect(el.querySelector('[role="listbox"]')).toBeNull();
  });

  it('follows the trigger when the page scrolls', async () => {
    const { fixture, el } = await render();
    const trigger = byTestId(el, 's');
    let top = 100;
    trigger.getBoundingClientRect = () => ({ top, bottom: top + 30, left: 10, right: 110, width: 100, height: 30, x: 10, y: top, toJSON: () => ({}) });
    trigger.click();
    await fixture.whenStable();
    const list = el.querySelector('ul.menu') as HTMLElement;
    expect(list.style.top).toBe('134px');
    top = 40;
    document.dispatchEvent(new Event('scroll'));
    expect(list.style.top).toBe('74px');
    // a scroll inside the list itself leaves it where it is
    top = 10;
    list.dispatchEvent(new Event('scroll'));
    expect(list.style.top).toBe('74px');
  });

  it('highlights the keyboard row only once the keyboard is used', async () => {
    const { fixture, el } = await render();
    byTestId(el, 's').click();
    await fixture.whenStable();
    const list = el.querySelector('ul.menu') as HTMLElement;
    expect(list.classList.contains('kbd')).toBe(false);
    byTestId(el, 's').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    await fixture.whenStable();
    expect(list.classList.contains('kbd')).toBe(true);
  });

  it('emits chosen then closes, and Tab closes without choosing', async () => {
    const { fixture, host, el } = await render();
    byTestId(el, 's').click();
    await fixture.whenStable();
    byTestId(el, 's-x').click();
    await fixture.whenStable();
    expect(host.chosen).toEqual(['x']);
    expect(el.querySelector('[role="listbox"]')).toBeNull();
    byTestId(el, 's').click();
    await fixture.whenStable();
    byTestId(el, 's').dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
    await fixture.whenStable();
    expect(el.querySelector('[role="listbox"]')).toBeNull();
    expect(host.chosen).toEqual(['x']);
  });

  it('stops Escape from reaching the dialog around it, but only while the list is open', async () => {
    const { fixture, el } = await render();
    const seen: string[] = [];
    el.addEventListener('keydown', (e) => seen.push((e as KeyboardEvent).key));
    byTestId(el, 's').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(seen).toEqual(['Escape']);
    byTestId(el, 's').click();
    await fixture.whenStable();
    byTestId(el, 's').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await fixture.whenStable();
    expect(seen).toEqual(['Escape']);
    expect(el.querySelector('[role="listbox"]')).toBeNull();
  });

  it('multiple: stays open after a choice and marks the selection', async () => {
    const { fixture, host, el } = await render();
    byTestId(el, 'm').click();
    await fixture.whenStable();
    expect(el.querySelector('[role="listbox"]')!.getAttribute('aria-multiselectable')).toBe('true');
    expect(byTestId(el, 'm-x').getAttribute('aria-selected')).toBe('true');
    expect(byTestId(el, 'm-y').getAttribute('aria-selected')).toBe('false');
    byTestId(el, 'm-y').click();
    await fixture.whenStable();
    expect(host.chosen).toEqual(['y']);
    expect(el.querySelector('[role="listbox"]')).not.toBeNull();
  });

  it('bare: draws the chevron alone', async () => {
    const { el } = await render();
    expect(byTestId(el, 'm').classList.contains('bare')).toBe(true);
    expect(getComputedStyle(byTestId(el, 'm').querySelector('.content')!).display).toBe('none');
    expect(byTestId(el, 's').classList.contains('bare')).toBe(false);
  });

  it('hangs the list from the anchor when one is given, as wide as it', async () => {
    await setupHarness();
    const fixture = TestBed.createComponent(Anchored);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const anchor = el.querySelector('div')!;
    anchor.getBoundingClientRect = () => new DOMRect(40, 10, 300, 50);
    byTestId(el, 'a').click();
    await fixture.whenStable();
    const list = el.querySelector<HTMLElement>('ul')!;
    expect(list.style.minWidth).toBe('300px');
    expect(list.style.left).toBe('40px');
    expect(list.style.top).toBe('64px');
  });
});

