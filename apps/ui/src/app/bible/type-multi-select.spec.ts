import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { allByTestId, byTestId, setupHarness } from '../../testing/harness';
import { TypeMultiSelect } from './type-multi-select';

@Component({
  imports: [TypeMultiSelect],
  template: `<wyon-type-multi-select [types]="['character', 'place', 'item']" label="Types" [counts]="{ character: 3, place: 1 }" [(value)]="picked" /><button id="outside" type="button">x</button>`,
})
class Host {
  readonly picked = signal<ReadonlySet<string>>(new Set());
}

async function render() {
  await setupHarness();
  const fixture = TestBed.createComponent(Host);
  document.body.appendChild(fixture.nativeElement);
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  const click = async (target: HTMLElement) => {
    target.click();
    await fixture.whenStable();
  };
  return { fixture, el, click, host: fixture.componentInstance };
}

describe('TypeMultiSelect', () => {
  it('is closed at first and shows the label', async () => {
    const { el } = await render();
    expect(allByTestId(el, 'filter-type-character')).toHaveLength(0);
    expect(byTestId(el, 'filter-types').textContent).toContain('Types');
    expect(byTestId(el, 'filter-types').getAttribute('aria-expanded')).toBe('false');
  });

  it('stays open while ticking several types and exposes aria-selected', async () => {
    const { el, click, host } = await render();
    await click(byTestId(el, 'filter-types'));
    expect(el.querySelector('[role="listbox"]')!.getAttribute('aria-multiselectable')).toBe('true');
    await click(byTestId(el, 'filter-type-character'));
    await click(byTestId(el, 'filter-type-place'));
    expect([...host.picked()].sort()).toEqual(['character', 'place']);
    expect(el.querySelectorAll('[role="option"][aria-selected="true"]')).toHaveLength(2);
    expect(allByTestId(el, 'filter-type-item')).toHaveLength(1);
    await click(byTestId(el, 'filter-type-character'));
    expect([...host.picked()]).toEqual(['place']);
  });

  it('shows the counts, defaulting to 0', async () => {
    const { el, click } = await render();
    await click(byTestId(el, 'filter-types'));
    expect(byTestId(el, 'filter-type-character').textContent).toContain('3');
    expect(byTestId(el, 'filter-type-item').textContent).toContain('0');
  });

  it('summarises the selection on the trigger', async () => {
    const { el, click } = await render();
    await click(byTestId(el, 'filter-types'));
    await click(byTestId(el, 'filter-type-character'));
    expect(byTestId(el, 'filter-types').textContent).not.toContain('Types');
  });

  it('closes on Escape and on an outside click', async () => {
    const { fixture, el, click } = await render();
    await click(byTestId(el, 'filter-types'));
    el.querySelector('wyon-type-multi-select')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await fixture.whenStable();
    expect(byTestId(el, 'filter-types').getAttribute('aria-expanded')).toBe('false');
    await click(byTestId(el, 'filter-types'));
    await click(el.querySelector('#outside') as HTMLElement);
    expect(byTestId(el, 'filter-types').getAttribute('aria-expanded')).toBe('false');
  });
});
