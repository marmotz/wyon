import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Callout, type CalloutVariant } from './callout';

@Component({
  imports: [Callout],
  template: '<p wyon-callout role="status" [variant]="variant()">Message</p>',
})
class Host {
  readonly variant = signal<CalloutVariant>('info');
}

describe('Callout', () => {
  it('keeps the element and its role, and follows the variant', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const callout = (fixture.nativeElement as HTMLElement).querySelector('p')!;
    expect(callout.getAttribute('role')).toBe('status');
    expect(callout.hasAttribute('data-variant')).toBe(false);
    for (const variant of ['warn', 'toast', 'error'] as const) {
      fixture.componentInstance.variant.set(variant);
      await fixture.whenStable();
      expect(callout.dataset['variant']).toBe(variant);
    }
  });
});
