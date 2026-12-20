import { Component, ElementRef, booleanAttribute, input, output, viewChild } from '@angular/core';
import { Icon } from './icon';

/**
 * The editable title of a sheet, a section or a text: a borderless field as wide as its text, with a pencil that
 * shows on hover. A click beside the text edits it too. The looks are the global `.title-field` rules.
 */
@Component({
  selector: 'wyon-title-field',
  imports: [Icon],
  host: { class: 'title-field', '(click)': 'focusEnd($event)' },
  template: `
    <input #field type="text" class="title-input" [attr.aria-label]="label()" [placeholder]="placeholder()" [value]="value()" [readOnly]="readOnly()" (input)="valueChange.emit(read($event))" (change)="committed.emit(read($event))" [attr.data-testid]="testId() || null" />
    @if (!readOnly()) {
      <svg wyon-icon class="nav-icon title-edit-icon" name="pencil" data-testid="title-edit-icon"></svg>
    }
  `,
})
export class TitleField {
  readonly value = input('');
  readonly label = input.required<string>();
  readonly placeholder = input('');
  /** Goes on the text input. */
  readonly testId = input('');
  /** Shows the title without letting it be edited: no pencil. */
  readonly readOnly = input(false, { transform: booleanAttribute });
  /** Follows the typing. */
  readonly valueChange = output<string>();
  /** The author left the field. */
  readonly committed = output<string>();

  private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('field');

  protected read(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  /** The field is only as wide as its text: a click beside it still edits, caret at the end. */
  protected focusEnd(event: MouseEvent): void {
    const input = this.field().nativeElement;
    if (event.target !== input) {
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
    }
  }
}
