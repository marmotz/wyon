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
