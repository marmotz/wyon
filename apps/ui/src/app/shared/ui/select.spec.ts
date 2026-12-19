import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { allByTestId, byTestId, chooseOption, selectedValue, setupHarness } from '../../../testing/harness';
import { Select, type SelectOption } from './select';

const OPTIONS: SelectOption[] = [
  { id: 'a', label: 'Alpha', description: 'First', count: 3 },
  { id: 'b', label: 'Beta', color: 'blue' },
  { id: 'c', label: 'Gamma' },
];

@Component({
  imports: [Select],
  template: `<wyon-select
    testId="pick"
    label="Letter"
    placeholder="Choose"
    [options]="options"
    [(value)]="value"
    [variant]="variant()"
    [emptyLabel]="emptyLabel()"
    [disabled]="disabled()"
    [invalid]="invalid()"
    (picked)="picks.push($event)"
  />`,
})
class Host {
  readonly options = OPTIONS;
  readonly value = signal('a');
  readonly variant = signal<'plain' | 'swatch' | 'chip'>('plain');
  readonly emptyLabel = signal<string | null>(null);
  readonly disabled = signal(false);
  readonly invalid = signal(false);
  readonly picks: string[] = [];
}

async function render() {
  await setupHarness();
  const fixture = TestBed.createComponent(Host);
  await fixture.whenStable();
  return { fixture, host: fixture.componentInstance, el: fixture.nativeElement as HTMLElement };
}

function key(el: HTMLElement, name: string): void {
  byTestId(el, 'pick').dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }));
}

describe('Select', () => {
  it('shows the current option on the trigger, with the list closed', async () => {
    const { el } = await render();
    const trigger = byTestId(el, 'pick');
    expect(trigger.textContent).toContain('Alpha');
    expect(selectedValue(el, 'pick')).toBe('a');
    expect(trigger.getAttribute('aria-haspopup')).toBe('listbox');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(el.querySelector('[role="listbox"]')).toBeNull();
  });

  it('opens the list with rich options and closes it on a choice', async () => {
    const { fixture, host, el } = await render();
    byTestId(el, 'pick').click();
    await fixture.whenStable();
    expect(byTestId(el, 'pick').getAttribute('aria-expanded')).toBe('true');
    expect(allByTestId(el, 'pick-a')[0]!.textContent).toContain('First');
    expect(byTestId(el, 'pick-a').textContent).toContain('3');
    expect(byTestId(el, 'pick-b').dataset['value']).toBe('b');
    byTestId(el, 'pick-b').click();
    await fixture.whenStable();
    expect(host.value()).toBe('b');
    expect(host.picks).toEqual(['b']);
    expect(el.querySelector('[role="listbox"]')).toBeNull();
  });

  it('emits picked even when the choice is the value already shown', async () => {
    const { fixture, host, el } = await render();
    await chooseOption(fixture, el, 'pick', 'a');
    expect(host.picks).toEqual(['a']);
    expect(host.value()).toBe('a');
  });

  it('adds the empty choice and shows the placeholder for an unknown value', async () => {
    const { fixture, host, el } = await render();
    host.emptyLabel.set('None');
    host.value.set('');
    await fixture.whenStable();
    expect(byTestId(el, 'pick').textContent).toContain('None');
    host.emptyLabel.set(null);
    await fixture.whenStable();
    expect(byTestId(el, 'pick').textContent).toContain('Choose');
  });

  it('draws the swatch and chip variants', async () => {
    const { fixture, host, el } = await render();
    host.variant.set('swatch');
    host.value.set('b');
    await fixture.whenStable();
    expect(byTestId(el, 'pick').querySelector('.color-dot')!.getAttribute('data-status-color')).toBe('blue');
    host.variant.set('chip');
    await fixture.whenStable();
    expect(byTestId(el, 'pick').classList.contains('chip')).toBe(true);
    expect(byTestId(el, 'pick').getAttribute('data-color')).toBe('blue');
  });

  it('opens with the arrows, moves, and picks with Enter', async () => {
    const { fixture, host, el } = await render();
    key(el, 'ArrowDown');
    await fixture.whenStable();
    const list = el.querySelector('[role="listbox"]')!;
    expect(list).not.toBeNull();
    expect(byTestId(el, 'pick').getAttribute('aria-activedescendant')).toBe(list.querySelector('[role="option"]')!.id);
    key(el, 'ArrowDown');
    key(el, 'ArrowDown');
    await fixture.whenStable();
    expect(byTestId(el, 'pick').getAttribute('aria-activedescendant')).toBe(list.querySelectorAll('[role="option"]')[2]!.id);
    key(el, 'Home');
    key(el, 'ArrowDown');
    key(el, 'Enter');
    await fixture.whenStable();
    expect(host.value()).toBe('b');
    expect(el.querySelector('[role="listbox"]')).toBeNull();
  });

  it('jumps to the last option with End and closes on Escape without choosing', async () => {
    const { fixture, host, el } = await render();
    key(el, 'End');
    await fixture.whenStable();
    expect(byTestId(el, 'pick-c').classList.contains('active')).toBe(true);
    key(el, 'Escape');
    await fixture.whenStable();
    expect(el.querySelector('[role="listbox"]')).toBeNull();
    expect(host.value()).toBe('a');
    expect(host.picks).toEqual([]);
  });

  it('activates the option whose name starts with the typed letters', async () => {
    const { fixture, el } = await render();
    key(el, 'g');
    await fixture.whenStable();
    expect(byTestId(el, 'pick-c').classList.contains('active')).toBe(true);
  });

  it('does not open when disabled, and flags an invalid field', async () => {
    const { fixture, host, el } = await render();
    host.disabled.set(true);
    host.invalid.set(true);
    await fixture.whenStable();
    const trigger = byTestId<HTMLButtonElement>(el, 'pick');
    expect(trigger.disabled).toBe(true);
    key(el, 'ArrowDown');
    await fixture.whenStable();
    expect(el.querySelector('[role="listbox"]')).toBeNull();
    expect(trigger.classList.contains('invalid')).toBe(true);
    expect(trigger.getAttribute('aria-invalid')).toBe('true');
  });

  it('still lists the options where showPopover does not exist', async () => {
    const { fixture, el } = await render();
    expect((HTMLElement.prototype as { showPopover?: unknown }).showPopover).toBeUndefined();
    byTestId(el, 'pick').click();
    await fixture.whenStable();
    expect(allByTestId(el, 'pick-a')).toHaveLength(1);
    expect(el.querySelectorAll('[role="option"]')).toHaveLength(3);
  });

  it('rings the trigger on any focus only for the plain variant', async () => {
    const { fixture, host, el } = await render();
    expect(byTestId(el, 'pick').classList).toContain('ring');
    host.variant.set('swatch');
    await fixture.whenStable();
    expect(byTestId(el, 'pick').classList).not.toContain('ring');
  });
});
