import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { List, type ListVariant } from './list';

@Component({
  imports: [List],
  template: '<ul wyon-list [variant]="variant()"><li>one</li><li class="selected">two</li></ul>',
})
class Host {
  readonly variant = signal<ListVariant>('plain');
}

describe('List', () => {
  async function render() {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    return { fixture, list: (fixture.nativeElement as HTMLElement).querySelector('ul')! };
  }

  it('keeps the list element and projects its items', async () => {
    const { list } = await render();
    expect([...list.children].map((li) => li.textContent)).toEqual(['one', 'two']);
    expect(list.hasAttribute('data-variant')).toBe(false);
  });

  it('exposes the variant to the styles', async () => {
    const { fixture, list } = await render();
    for (const variant of ['lines', 'tree'] as const) {
      fixture.componentInstance.variant.set(variant);
      await fixture.whenStable();
      expect(list.getAttribute('data-variant')).toBe(variant);
    }
  });
});
