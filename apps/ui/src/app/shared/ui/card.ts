import { Component, input } from '@angular/core';

export type CardVariant = 'box' | 'plain' | 'interactive';

/**
 * The bordered surface of the application, as an attribute so that the element keeps its semantics. `box` is a
 * padded block, `plain` only the frame (the content sets the padding) and `interactive` a large choice or shortcut
 * on a `<a>` or `<button>`. Hover and selected looks belong to the context.
 */
@Component({
  selector: '[wyon-card]',
  template: '<ng-content />',
  host: { '[attr.data-variant]': 'variant() === "box" ? null : variant()' },
  styles: `
    :host { border: 1px solid var(--border); border-radius: var(--radius-lg); padding: 1rem 1.25rem; background: var(--surface); }
    :host([data-variant='plain']) { border-radius: var(--radius); padding: 0; }
    :host([data-variant='interactive']) {
      display: flex; align-items: center; gap: 0.75rem; min-height: 6.8rem; box-sizing: border-box; border-radius: var(--radius);
      color: var(--text); font-weight: 600; text-decoration: none; cursor: pointer;
    }
  `,
})
export class Card {
  readonly variant = input<CardVariant>('box');
}
