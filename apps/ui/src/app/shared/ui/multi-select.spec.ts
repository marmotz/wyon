import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { allByTestId, byTestId, setupHarness } from '../../../testing/harness';
import { MultiSelect, type MultiSelectOption } from './multi-select';

@Component({
  imports: [MultiSelect],
  template: `<wyon-multi-select testId="filter-types" [options]="options" label="Types" summary="Some" [searchLabel]="searchLabel()" emptyText="Nothing" [(value)]="picked" /><button id="outside" type="button">x</button>`,
})
class Host {
  readonly options: MultiSelectOption[] = [
    { id: 'character', label: 'Character', count: 3 },
    { id: 'place', label: 'Place', count: 1 },
    { id: 'item', label: 'Item' },
  ];
  readonly searchLabel = signal('');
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

describe('MultiSelect', () => {
  it('is closed at first and shows the label', async () => {
    const { el } = await render();
    expect(allByTestId(el, 'filter-types-character')).toHaveLength(0);
    expect(byTestId(el, 'filter-types').textContent).toContain('Types');
    expect(byTestId(el, 'filter-types').getAttribute('aria-expanded')).toBe('false');
  });

  it('stays open while ticking several types and exposes aria-selected', async () => {
    const { el, click, host } = await render();
    await click(byTestId(el, 'filter-types'));
    expect(el.querySelector('[role="listbox"]')!.getAttribute('aria-multiselectable')).toBe('true');
    await click(byTestId(el, 'filter-types-character'));
    await click(byTestId(el, 'filter-types-place'));
    expect([...host.picked()].sort()).toEqual(['character', 'place']);
    expect(el.querySelectorAll('[role="option"][aria-selected="true"]')).toHaveLength(2);
    expect(allByTestId(el, 'filter-types-item')).toHaveLength(1);
    await click(byTestId(el, 'filter-types-character'));
    expect([...host.picked()]).toEqual(['place']);
  });

  it('shows the counts, defaulting to 0', async () => {
    const { el, click } = await render();
    await click(byTestId(el, 'filter-types'));
    expect(byTestId(el, 'filter-types-character').textContent).toContain('3');
    expect(byTestId(el, 'filter-types-item').textContent).toContain('0');
  });

  it('summarises the selection on the trigger', async () => {
    const { el, click } = await render();
    await click(byTestId(el, 'filter-types'));
    await click(byTestId(el, 'filter-types-character'));
    expect(byTestId(el, 'filter-types').textContent).toContain('Some');
  });

  it('shows a check box that is ticked only for the selected options', async () => {
    const { el, click } = await render();
    await click(byTestId(el, 'filter-types'));
    expect(el.querySelectorAll('.check')).toHaveLength(3);
    expect(el.querySelectorAll('.check svg')).toHaveLength(0);
    await click(byTestId(el, 'filter-types-place'));
    expect(byTestId(el, 'filter-types-place').querySelector('.check svg')).toBeTruthy();
    expect(byTestId(el, 'filter-types-item').querySelector('.check svg')).toBeNull();
  });

  it('closes on Escape and on an outside click', async () => {
    const { fixture, el, click } = await render();
    await click(byTestId(el, 'filter-types'));
    byTestId(el, 'filter-types').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await fixture.whenStable();
    expect(byTestId(el, 'filter-types').getAttribute('aria-expanded')).toBe('false');
    await click(byTestId(el, 'filter-types'));
    // A browser light-dismisses the popover on the press outside; the shell then closes the list.
    el.querySelector('[role="listbox"]')!.dispatchEvent(Object.assign(new Event('toggle'), { newState: 'closed' }));
    await fixture.whenStable();
    expect(byTestId(el, 'filter-types').getAttribute('aria-expanded')).toBe('false');
  });

  it('filters a long list with its search field and ticks with the keyboard', async () => {
    const { fixture, el, click, host } = await render();
    host.searchLabel.set('Search');
    await fixture.whenStable();
    await click(byTestId(el, 'filter-types'));
    const search = byTestId(el, 'filter-types-search') as HTMLInputElement;
    const type = async (text: string) => {
      search.value = text;
      search.dispatchEvent(new Event('input'));
      await fixture.whenStable();
    };
    const press = async (key: string) => {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      search.dispatchEvent(event);
      await fixture.whenStable();
      return event;
    };

    await type('PLÁ');
    expect(el.querySelectorAll('[role="option"]')).toHaveLength(1);
    expect(byTestId(el, 'filter-types-place').querySelector('strong')?.textContent).toBe('Pla');
    expect((await press(' ')).defaultPrevented).toBe(false);
    await press('Enter');
    expect([...host.picked()]).toEqual(['place']);

    await type('zzz');
    expect(el.querySelectorAll('[role="option"]')).toHaveLength(0);
    expect(el.textContent).toContain('Nothing');

    // a new opening starts from the whole list
    await press('Escape');
    await click(byTestId(el, 'filter-types'));
    expect(el.querySelectorAll('[role="option"]')).toHaveLength(3);
  });

  it('has no search field unless asked for', async () => {
    const { el, click } = await render();
    await click(byTestId(el, 'filter-types'));
    expect(allByTestId(el, 'filter-types-search')).toHaveLength(0);
  });
});
