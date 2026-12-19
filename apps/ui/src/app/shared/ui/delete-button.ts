import { Component, input, output } from '@angular/core';
import { Button } from './button';

/**
 * Icon-only delete button (red trash can, background on hover). `label` is both the tooltip and the accessible name,
 * `testId` goes on the inner button. Use it for every "remove this row" action instead of a text button.
 * Put it as a direct child of a row with the `deletable` class: the row then turns red while the button is hovered or focused.
 */
@Component({
  selector: 'wyon-delete-button',
  imports: [Button],
  template: `
    <button wyon-button icon variant="ghost-danger" type="button" class="danger-icon" [title]="label()" [attr.aria-label]="label()" [disabled]="disabled()" [attr.aria-haspopup]="popup() || null" [attr.aria-expanded]="popup() ? expanded() : null" [attr.data-testid]="testId() || null" (click)="pressed.emit($any($event.currentTarget))">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" /></svg>
    </button>
  `,
})
export class DeleteButton {
  readonly label = input.required<string>();
  readonly testId = input('');
  readonly disabled = input(false);
  /** Set when the button opens something (`aria-haspopup`), with `expanded` telling whether it is open. */
  readonly popup = input('');
  readonly expanded = input(false);
  /** Emits the inner button, to anchor a popover under it. */
  readonly pressed = output<HTMLElement>();
}
