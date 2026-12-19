import { Component, input } from '@angular/core';

export type CalloutVariant = 'info' | 'warn' | 'toast' | 'error';

/**
 * A message block, as an attribute so that the element and its role stay the caller's. `info` and `warn` sit in the
 * page; `toast` and `error` are the floating notices, `error` in the danger colour.
 */
@Component({
  selector: '[wyon-callout]',
  template: '<ng-content />',
  host: { '[attr.data-variant]': 'variant() === "info" ? null : variant()' },
  styles: `
    :host { display: flex; align-items: center; gap: 0.75rem; flex-wrap: wrap; padding: 0.6rem 0.9rem; border-radius: var(--radius); background: var(--surface-2); margin: 0.5rem 0; }
    :host([data-variant='warn']) { background: var(--warn-bg); }
    :host([data-variant='toast']), :host([data-variant='error']) {
      gap: 0.5rem; flex-wrap: nowrap; padding: 0.5rem 0.75rem; margin: 0; background: var(--surface); border: 1px solid var(--border); box-shadow: var(--shadow);
    }
    :host([data-variant='error']) { color: var(--danger); border-color: var(--danger); }
  `,
})
export class Callout {
  readonly variant = input<CalloutVariant>('info');
}
