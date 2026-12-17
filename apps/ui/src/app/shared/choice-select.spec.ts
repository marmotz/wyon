import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { allByTestId, byTestId, choiceValue, setupHarness } from '../../testing/harness';
import { ColorSelect } from './color-select';
import type { ChoiceOption } from './choice-select';

const OPTIONS: ChoiceOption[] = [
  { id: 'orange', label: 'Orange', color: 'orange' },
  { id: 'blue', label: 'Blue', color: 'blue' },
];

@Component({
  imports: [ColorSelect],
  template: `<wyon-color-select [options]="options" [(value)]="value" label="Colour" />`,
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
    const trigger = byTestId(el, 'choice-trigger');
    expect(trigger.textContent!.trim()).toBe('Orange');
    expect(trigger.querySelector('.color-dot')!.getAttribute('data-status-color')).toBe('orange');
    expect(choiceValue(el)).toBe('orange');
    expect(el.querySelector('[role="listbox"]')).toBeNull();
  });

  it('opens the list, picks a colour and closes', async () => {
    const { fixture, el } = await render();
    byTestId(el, 'choice-trigger').click();
    await fixture.whenStable();
    const options = allByTestId(el, 'choice-option');
    expect(options.map((o) => o.textContent!.trim())).toEqual(['Orange', 'Blue']);
    expect(options[1]!.querySelector('.color-dot')!.getAttribute('data-status-color')).toBe('blue');
    options[1]!.click();
    await fixture.whenStable();
    expect(fixture.componentInstance.value()).toBe('blue');
    expect(choiceValue(el)).toBe('blue');
    expect(el.querySelector('[role="listbox"]')).toBeNull();
  });

  it('closes on Escape', async () => {
    const { fixture, el } = await render();
    byTestId(el, 'choice-trigger').click();
    await fixture.whenStable();
    byTestId(el, 'choice-trigger').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await fixture.whenStable();
    expect(el.querySelector('[role="listbox"]')).toBeNull();
  });
});
