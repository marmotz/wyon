import { Component, input } from '@angular/core';

/**
 * A hint shown at once over what the pointer is on, placed by the caller in its positioned parent: `x` and `y`
 * point at the middle of the top edge of the target. `align` (0 to 100) shifts the bubble so that it stays inside
 * the parent near its sides.
 */
@Component({
  selector: 'wyon-tooltip',
  template: '{{ text() }}',
  host: {
    role: 'tooltip',
    '[style.left.px]': 'x()',
    '[style.top.px]': 'y()',
    '[style.transform]': '"translate(-" + align() + "%, calc(-100% - 6px))"',
  },
  styles: `
    :host {
      position: absolute; z-index: 20; pointer-events: none; white-space: nowrap; padding: 0.3rem 0.6rem;
      border: 1px solid var(--border); border-radius: var(--radius); background: var(--surface); color: var(--text);
      box-shadow: var(--shadow); font-size: 0.8rem;
    }
  `,
})
export class Tooltip {
  readonly text = input.required<string>();
  readonly x = input.required<number>();
  readonly y = input.required<number>();
  readonly align = input(50);
}
