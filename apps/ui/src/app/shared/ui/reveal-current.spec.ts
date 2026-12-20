import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { revealCurrent } from './reveal-current';

@Component({
  template: `
    @for (id of rows(); track id) {
      <p [attr.data-id]="id">{{ id }}</p>
    }
  `,
})
class Host {
  readonly current = signal<string | null>(null);
  readonly rows = signal<readonly string[]>([]);

  constructor() {
    revealCurrent(this.current, this.rows, (id) => `[data-id="${id}"]`);
  }
}

describe('revealCurrent', () => {
  const original = Element.prototype.scrollIntoView;
  afterEach(() => {
    Element.prototype.scrollIntoView = original;
  });

  it('scrolls to the current row once it is drawn, and again only for another one', async () => {
    const scrolled = vi.fn();
    Element.prototype.scrollIntoView = function (this: Element) {
      scrolled(this.textContent);
    };
    const fixture = TestBed.createComponent(Host);
    const host = fixture.componentInstance;
    host.current.set('b');
    await fixture.whenStable();
    expect(scrolled).not.toHaveBeenCalled();
    host.rows.set(['a', 'b']);
    await fixture.whenStable();
    host.rows.set(['a', 'b', 'c']);
    await fixture.whenStable();
    expect(scrolled.mock.calls).toEqual([['b']]);
    host.current.set('c');
    await fixture.whenStable();
    host.current.set(null);
    await fixture.whenStable();
    host.current.set('c');
    await fixture.whenStable();
    expect(scrolled.mock.calls).toEqual([['b'], ['c'], ['c']]);
  });
});
