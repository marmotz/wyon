import { Component, booleanAttribute, input, output } from '@angular/core';

/**
 * A native checkbox with its text, which is the projected content and names the box. Without content, give
 * `ariaLabel`. `row` lays box and text out side by side with the usual gap, `small` shrinks the text.
 */
@Component({
  selector: 'wyon-checkbox',
  template: `
    <label [class.row]="row()" [class.small]="small()" [class.chip]="chip()" [class.stacked]="stacked()" [class.alone]="ariaLabel() !== ''">
      <input
        type="checkbox"
        [checked]="checked()"
        [indeterminate]="indeterminate()"
        [disabled]="disabled()"
        [attr.aria-label]="ariaLabel() || null"
        [attr.data-testid]="testId() || null"
        [attr.data-name]="name() || null"
        (change)="checkedChange.emit($any($event.target).checked)"
      />&ngsp;<ng-content />
    </label>
  `,
  styles: `
    :host { display: contents; }
    input {
      appearance: none; position: relative; flex: none; box-sizing: border-box; width: 1.15rem; height: 1.15rem; margin: 0; padding: 0;
      vertical-align: -0.22em; border: 1.5px solid color-mix(in srgb, var(--muted) 55%, transparent); border-radius: 5px;
      background: var(--surface); cursor: pointer; transition: background-color 0.12s, border-color 0.12s;
    }
    input:hover:not(:disabled) { border-color: var(--accent); }
    input:checked, input:indeterminate { background: var(--accent); border-color: var(--accent); }
    /* the tick, then the dash of the mixed state, drawn in the text colour of the accent */
    input:checked::after { content: ''; position: absolute; left: 0.3rem; top: 0.08rem; width: 0.28rem; height: 0.6rem; border: solid var(--accent-text); border-width: 0 2px 2px 0; transform: rotate(45deg); }
    input:indeterminate::after { content: ''; position: absolute; left: 0.2rem; right: 0.2rem; top: calc(50% - 1px); border: 0; height: 2px; background: var(--accent-text); transform: none; width: auto; }
    input:focus:not(:focus-visible) { box-shadow: none; }
    input:disabled { opacity: 0.5; cursor: default; }
    /* A box without text takes no line of its own: the box itself is the item of the surrounding layout. */
    .alone { display: contents; }
    .stacked { display: flex; flex-direction: column-reverse; align-items: center; gap: 0.25rem; margin-bottom: 0.5rem; }
    .stacked ::ng-deep span { font-size: 0.8rem; font-weight: 600; color: var(--muted); }
  `,
})
export class Checkbox {
  readonly checked = input(false);
  readonly indeterminate = input(false);
  readonly disabled = input(false);
  readonly row = input(false, { transform: booleanAttribute });
  readonly small = input(false, { transform: booleanAttribute });
  /** Draws the whole box and text as a chip. */
  readonly chip = input(false, { transform: booleanAttribute });
  /** The text, in a `<span>`, styled as a field caption above the centred box. */
  readonly stacked = input(false, { transform: booleanAttribute });
  readonly ariaLabel = input('');
  readonly testId = input('');
  readonly name = input('');
  readonly checkedChange = output<boolean>();
}
