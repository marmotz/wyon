import { Component, booleanAttribute, input } from '@angular/core';

/**
 * A form field: caption, control, hint and error, on a native `<label>` (around an `<input>` or `<textarea>`,
 * which it then names) or a `<div>` (around a select of the catalogue, never a `<label>`). `for` renders the
 * caption as a `<label>` of the control with that id. An `error` is shown in red and marks the field invalid.
 */
@Component({
  selector: 'label[wyon-field], div[wyon-field]',
  template: `
    @if (label()) {
      @if (for()) {
        <label class="caption" [for]="for()">{{ label() }}</label>
      } @else {
        <span class="caption">{{ label() }}</span>
      }
    }
    <ng-content />
    @if (hint()) {
      <small class="muted">{{ hint() }}</small>
    }
    @if (error()) {
      <p class="error small" role="alert" data-testid="field-problem">{{ error() }}</p>
    }
  `,
  host: {
    '[class.invalid]': '!!error()',
    '[attr.data-spaced]': 'spaced() ? "" : null',
    '[attr.data-inline]': 'inline() ? "" : null',
  },
  styles: `
    :host { display: flex; flex-direction: column; gap: 0.25rem; margin-bottom: 0.5rem; }
    :host([data-spaced]) { margin-bottom: 0.75rem; }
    .caption:where(span) { font-size: 0.8rem; font-weight: 600; color: var(--muted); }
    :host([data-inline]) { flex-direction: row; align-items: center; margin-bottom: 0; }
    :host([data-inline]) > .caption { font-size: inherit; font-weight: inherit; color: inherit; }
    :host(.invalid) ::ng-deep :where(input, textarea) { border-color: var(--danger); }
  `,
})
export class Field {
  readonly label = input('');
  readonly for = input('');
  readonly hint = input('');
  readonly error = input<string | null>(null);
  /** The wider bottom margin of the fields of a sheet. */
  readonly spaced = input(false, { transform: booleanAttribute });
  /** Caption and control side by side, the caption in the text style (tool bars). */
  readonly inline = input(false, { transform: booleanAttribute });
}
