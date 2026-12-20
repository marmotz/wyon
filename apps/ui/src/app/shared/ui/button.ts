import { Component, booleanAttribute, input } from '@angular/core';

export type ButtonVariant = 'default' | 'primary' | 'danger' | 'ghost' | 'ghost-danger' | 'link';
export type ButtonSize = 'md' | 'sm';

/**
 * The button of the application, on a native `<button>` or `<a>` so that type, disabled, aria attributes and
 * events stay the native ones. `aria-pressed` / `aria-selected` give the selected look, with the same font weight so
 * that nothing moves on click. An `icon` button holds
 * a single SVG and needs an accessible name from the caller.
 */
@Component({
  selector: 'button[wyon-button], a[wyon-button]',
  template: '<ng-content />',
  host: {
    '[attr.data-variant]': 'variant() === "default" ? null : variant()',
    '[attr.data-size]': 'size() === "md" ? null : size()',
    '[attr.data-icon]': 'icon() ? "" : null',
    '[attr.data-left]': 'left() ? "" : null',
    '[attr.data-block]': 'block() ? "" : null',
  },
  styles: `
    :host {
      display: inline-flex; align-items: center; gap: 0.4rem; padding: 0.45rem 0.95rem; border: 1px solid var(--border); font-weight: 500;
      border-radius: var(--radius); background: var(--surface); cursor: pointer; text-decoration: none; color: var(--text);
    }
    :host(:hover:not(:disabled)) { background: var(--surface-2); }
    :host(:disabled) { opacity: 0.5; cursor: not-allowed; }

    :host([data-icon]) { display: inline-grid; place-items: center; width: 2rem; height: 2rem; padding: 0; border: 0; background: none; line-height: 0; color: var(--muted); }
    :host([data-icon]:hover) { background: var(--surface-2); color: var(--text); }
    :host([data-icon]) ::ng-deep svg { width: 1.1rem; height: 1.1rem; fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
    :host([data-icon]) ::ng-deep svg .fill { fill: currentColor; fill-opacity: 0.25; stroke: none; }

    :host([data-variant='primary']) { background: var(--accent); color: var(--accent-text); border-color: var(--accent); font-weight: 600; }
    :host([data-variant='primary']:hover:not(:disabled)) { background: var(--accent); filter: brightness(1.08); }
    :host([data-variant='danger']) { color: var(--danger); border-color: var(--danger); }
    :host([data-variant='ghost']) { border-color: transparent; background: transparent; }
    :host([data-variant='ghost-danger']) { color: var(--danger); border-color: transparent; background: transparent; }
    :host([data-variant='link']) { border: none; background: none; color: var(--accent); padding: 0; text-decoration: underline; }

    :host([data-left]) { justify-content: flex-start; text-align: left; }
    :host([data-block]) { display: flex; flex-direction: column; align-items: flex-start; width: 100%; }
    :host([data-size='sm']) { padding: 0.3rem 0.75rem; font-size: 0.85rem; }
    :host([aria-pressed='true']), :host([aria-selected='true']) { background: var(--accent-soft); color: var(--accent); border-color: transparent; }
  `,
})
export class Button {
  readonly variant = input<ButtonVariant>('default');
  readonly size = input<ButtonSize>('md');
  readonly icon = input(false, { transform: booleanAttribute });
  readonly left = input(false, { transform: booleanAttribute });
  readonly block = input(false, { transform: booleanAttribute });
}
