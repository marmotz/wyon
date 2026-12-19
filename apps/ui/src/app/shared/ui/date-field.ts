import { Component, computed, inject, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { LanguageService } from '../../core/i18n/i18n';
import { Button } from './button';
import { datePlaceholder, formatDate, parseDate } from './date-format';
import { Icon } from './icon';

/**
 * A date typed the way the interface language writes it, with a calendar button. `value` and the outputs are
 * the stored form (`YYYY`, `YYYY-MM` or `YYYY-MM-DD`); unreadable text is reported unchanged, an empty field
 * as `''`. `valueChange` follows the typing, `committed` fires once the author leaves the field or picks a day.
 */
@Component({
  selector: 'wyon-date-field',
  imports: [Button, Icon, TranslocoPipe],
  host: { style: 'display: block' },
  template: `
    <div class="date-field">
      <input type="text" [attr.id]="inputId() || null" [placeholder]="placeholder()" [value]="shown()" (input)="valueChange.emit(read($event))" (change)="commit($event)" [attr.data-testid]="testId() || null" />
      <button type="button" wyon-button icon class="date-pick" [attr.aria-label]="'sheet.pick-date' | transloco" (click)="openPicker(picker)" data-testid="date-pick">
        <svg wyon-icon name="calendar"></svg>
      </button>
      <input #picker class="date-native" type="date" tabindex="-1" aria-hidden="true" [value]="fullDate()" (input)="$event.stopPropagation()" (change)="pick($event)" data-testid="date-native" />
    </div>
  `,
})
export class DateField {
  readonly value = input('');
  readonly inputId = input('');
  /** Goes on the text input. */
  readonly testId = input('');
  readonly valueChange = output<string>();
  readonly committed = output<string>();

  private readonly language = inject(LanguageService);
  protected readonly placeholder = computed(() => datePlaceholder(this.language.active()));

  protected shown(): string {
    return formatDate(this.value(), this.language.active());
  }

  protected read(event: Event): string {
    return parseDate((event.target as HTMLInputElement).value, this.language.active());
  }

  /** Rewrites what was typed the usual way: `value` may not change, so the binding would leave it as typed. */
  protected commit(event: Event): void {
    const value = this.read(event);
    (event.target as HTMLInputElement).value = formatDate(value, this.language.active());
    this.committed.emit(value);
  }

  /** The value when it is a full date (the native picker only knows those). */
  protected fullDate(): string {
    return /^\d{4}-\d{2}-\d{2}$/.test(this.value()) ? this.value() : '';
  }

  protected openPicker(picker: HTMLInputElement): void {
    if (typeof picker.showPicker === 'function') {
      picker.showPicker();
    } else {
      picker.focus();
    }
  }

  protected pick(event: Event): void {
    event.stopPropagation();
    const text = (event.target as HTMLInputElement).value;
    this.valueChange.emit(text);
    this.committed.emit(text);
  }
}
