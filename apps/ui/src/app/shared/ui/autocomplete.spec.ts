import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { allByTestId, byTestId, fill } from '../../../testing/harness';
import { Autocomplete } from './autocomplete';

const ITEMS = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];

@Component({
  imports: [Autocomplete],
  template: `
    <wyon-autocomplete
      [items]="items()"
      label="Search"
      [popup]="popup()"
      [(query)]="query"
      (chosen)="picked.push($event.id)"
      testId="field"
      optionTestId="option"
      emptyText="Nothing"
      emptyTestId="empty"
    >
      <ng-template let-item>{{ item.id }}</ng-template>
    </wyon-autocomplete>
  `,
})
class Host {
  readonly items = signal(ITEMS);
  readonly popup = signal(false);
  readonly query = signal('');
  readonly picked: string[] = [];
}

describe('Autocomplete', () => {
  let fixture: ReturnType<typeof TestBed.createComponent<Host>>;
  let host: Host;
  let el: HTMLElement;

  const press = (key: string): KeyboardEvent => {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
    byTestId(el, 'field').dispatchEvent(event);
    fixture.detectChanges();
    return event;
  };
  const selected = (): string[] => allByTestId(el, 'option').map((o) => (o.closest('li')!.getAttribute('aria-selected') === 'true' ? o.textContent!.trim() : '')).filter(Boolean);

  beforeEach(() => {
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    el = fixture.nativeElement;
    fixture.detectChanges();
  });

  it('starts on the first row, wraps both ways and picks with Enter', () => {
    expect(selected()).toEqual(['a']);
    press('ArrowUp');
    expect(selected()).toEqual(['c']);
    press('ArrowDown');
    press('ArrowDown');
    press('Enter');
    expect(host.picked).toEqual(['b']);
  });

  it('follows the typed query and goes back to the first row', () => {
    press('ArrowDown');
    fill(byTestId(el, 'field'), 'x');
    fixture.detectChanges();
    expect(host.query()).toBe('x');
    expect(selected()).toEqual(['a']);
  });

  it('shows the empty text when nothing matches', () => {
    host.items.set([]);
    fixture.detectChanges();
    expect(byTestId(el, 'empty').textContent).toContain('Nothing');
  });

  it('leaves Escape to the surrounding window', () => {
    expect(press('Escape').defaultPrevented).toBe(false);
  });

  describe('popup', () => {
    beforeEach(() => {
      host.popup.set(true);
      host.query.set('x');
      fixture.detectChanges();
    });

    it('has no active row until an arrow key, and Enter takes the first one', () => {
      expect(selected()).toEqual([]);
      press('Enter');
      expect(host.picked).toEqual(['a']);
      press('ArrowUp');
      expect(selected()).toEqual(['c']);
    });

    it('picks the clicked row', () => {
      allByTestId(el, 'option')[1]!.click();
      expect(host.picked).toEqual(['b']);
    });

    it('empties the field on Escape', () => {
      expect(press('Escape').defaultPrevented).toBe(true);
      expect(host.query()).toBe('');
    });

    it('drops the list when nothing matches', () => {
      host.items.set([]);
      fixture.detectChanges();
      expect(el.querySelector('ul')).toBeNull();
    });
  });
});
