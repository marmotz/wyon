import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { allByTestId, byTestId, choiceValue, pickChoice, setupHarness, waitFor } from '../../testing/harness';
import { StatusStore } from '../core/project/status-store';
import { StatusSelect } from './status-select';

@Component({
  imports: [StatusSelect],
  template: `<wyon-status-select [(value)]="value" />`,
})
class Host {
  readonly value = signal<string | null>('todo');
}

async function render(initial: string | null = 'todo') {
  await setupHarness({ project: true });
  const store = TestBed.inject(StatusStore);
  await waitFor(() => store.statuses().length > 0);
  const fixture = TestBed.createComponent(Host);
  fixture.componentInstance.value.set(initial);
  await fixture.whenStable();
  return { fixture, el: fixture.nativeElement as HTMLElement };
}

describe('StatusSelect', () => {
  it('draws the trigger itself as the coloured status chip', async () => {
    const { el } = await render();
    const trigger = byTestId(el, 'choice-trigger');
    expect(trigger.classList.contains('chip')).toBe(true);
    expect(trigger.classList.contains('status')).toBe(true);
    expect(trigger.getAttribute('data-color')).toBe('orange');
    expect(trigger.textContent!.trim()).not.toBe('');
  });

  it('is neutral without a status and offers every status as a chip', async () => {
    const { fixture, el } = await render(null);
    expect(byTestId(el, 'choice-trigger').getAttribute('data-color')).toBeNull();
    byTestId(el, 'choice-trigger').click();
    await fixture.whenStable();
    const options = allByTestId(el, 'choice-option');
    expect(options.map((o) => o.dataset['value'])).toEqual(['', 'todo', 'done']);
    expect(options.map((o) => o.getAttribute('data-color'))).toEqual([null, 'orange', 'green']);
    // each option is a full-width row (hover and selected states) that holds the coloured chip
    expect(options.every((o) => !o.classList.contains('chip'))).toBe(true);
    const chips = options.map((o) => o.querySelector('.chip.status'));
    expect(chips.map((c) => c?.getAttribute('data-color'))).toEqual([null, 'orange', 'green']);
    expect(options.map((o) => o.closest('li')?.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false']);
  });

  it('writes the chosen status, and null when "no status" is chosen', async () => {
    const { fixture, el } = await render();
    await pickChoice(fixture, el, 'done');
    expect(fixture.componentInstance.value()).toBe('done');
    expect(choiceValue(el)).toBe('done');
    await pickChoice(fixture, el, '');
    expect(fixture.componentInstance.value()).toBeNull();
  });

  it('keeps a status the project no longer defines selectable', async () => {
    const { fixture, el } = await render('legacy');
    expect(choiceValue(el)).toBe('legacy');
    byTestId(el, 'choice-trigger').click();
    await fixture.whenStable();
    expect(allByTestId(el, 'choice-option').map((o) => o.dataset['value'])).toContain('legacy');
  });
});
