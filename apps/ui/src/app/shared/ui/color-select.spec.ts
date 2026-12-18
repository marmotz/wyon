import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { byTestId, selectedValue, setupHarness } from '../../../testing/harness';
import { ColorSelect } from './color-select';
import type { SelectOption } from './select';

const OPTIONS: SelectOption[] = [
  { id: 'orange', label: 'Orange', color: 'orange' },
  { id: 'blue', label: 'Blue', color: 'blue' },
];

@Component({
  imports: [ColorSelect],
  template: `<wyon-color-select [options]="options" [(value)]="value" label="Colour" testId="col" />`,
})
class Host {
  readonly options = OPTIONS;
  readonly value = signal('orange');
}

async function render() {
  await setupHarness();
  const fixture = TestBed.createComponent(Host);
  await fixture.whenStable();
  return { fixture, el: fixture.nativeElement as HTMLElement };
}

describe('ColorSelect', () => {
  it('shows the current colour as a dot followed by its name', async () => {
    const { el } = await render();
    const trigger = byTestId(el, 'col');
    expect(trigger.textContent!.trim()).toBe('Orange');
    expect(trigger.querySelector('.color-dot')!.getAttribute('data-status-color')).toBe('orange');
    expect(selectedValue(el, 'col')).toBe('orange');
    expect(el.querySelector('[role="listbox"]')).toBeNull();
  });

  it('opens the list, picks a colour and closes', async () => {
    const { fixture, el } = await render();
    byTestId(el, 'col').click();
    await fixture.whenStable();
    const options = [...el.querySelectorAll<HTMLElement>('[data-testid^="col-"]')];
    expect(options.map((o) => o.textContent!.trim())).toEqual(['Orange', 'Blue']);
    expect(options[1]!.querySelector('.color-dot')!.getAttribute('data-status-color')).toBe('blue');
    options[1]!.click();
    await fixture.whenStable();
    expect(fixture.componentInstance.value()).toBe('blue');
    expect(selectedValue(el, 'col')).toBe('blue');
    expect(el.querySelector('[role="listbox"]')).toBeNull();
  });

  it('closes on Escape', async () => {
    const { fixture, el } = await render();
    byTestId(el, 'col').click();
    await fixture.whenStable();
    byTestId(el, 'col').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await fixture.whenStable();
    expect(el.querySelector('[role="listbox"]')).toBeNull();
  });
});
