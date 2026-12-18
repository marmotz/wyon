import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, input, model, signal } from '@angular/core';

/** One choice of a {@link ChoiceSelect}: `color` is a status colour id, `palette` an interface palette id. */
export interface ChoiceOption {
  readonly id: string;
  readonly label: string;
  readonly color?: string;
  readonly palette?: string;
  /** Any CSS colour, for a dot that is neither a status colour nor a palette. */
  readonly swatch?: string;
}

/**
 * Drop-down whose options carry a colour (a native select cannot draw them).
 * - `swatch`: a round colour dot followed by the name.
 * - `chip`: the option itself is drawn as the rounded, coloured chip, trigger included.
 */
@Component({
  selector: 'wyon-choice-select',
  imports: [NgTemplateOutlet],
  host: { '(keydown.escape)': 'open.set(false)', '(focusout)': 'onFocusOut($event)' },
  template: `
    <ng-template #face let-o>
      @if (variant() === 'swatch') {
        <span class="color-dot" aria-hidden="true" [attr.data-status-color]="o.color" [attr.data-palette]="o.palette" [attr.data-theme]="theme()" [style.--sw]="o.swatch"></span>
        <span class="grow">{{ o.label }}</span>
      } @else {
        <span class="grow">{{ o.label }}</span>
      }
    </ng-template>
    <button
      type="button"
      class="type-select-button choice-trigger"
      [class.chip]="variant() === 'chip'"
      [class.status]="variant() === 'chip'"
      [attr.data-color]="variant() === 'chip' ? current().color : null"
      aria-haspopup="listbox"
      [attr.aria-expanded]="open()"
      [attr.aria-label]="label()"
      [attr.data-value]="value()"
      (click)="open.set(!open())"
      data-testid="choice-trigger"
    >
      <ng-container *ngTemplateOutlet="face; context: { $implicit: current() }" />
    </button>
    @if (open()) {
      <ul class="plain type-select-list" role="listbox" [attr.aria-label]="label()">
        @for (o of options(); track o.id) {
          <li role="option" [attr.aria-selected]="o.id === value()">
            <button type="button" class="btn ghost choice-option" [attr.data-color]="variant() === 'chip' ? o.color : null" (click)="pick(o.id)" data-testid="choice-option" [attr.data-value]="o.id">
              @if (variant() === 'chip') {
                <span class="chip status" [attr.data-color]="o.color">{{ o.label }}</span>
              } @else {
                <ng-container *ngTemplateOutlet="face; context: { $implicit: o }" />
              }
            </button>
          </li>
        }
      </ul>
    }
  `,
})
export class ChoiceSelect {
  readonly options = input.required<readonly ChoiceOption[]>();
  readonly variant = input<'swatch' | 'chip'>('swatch');
  readonly label = input('');
  /** Interface theme the palette swatches are drawn for. */
  readonly theme = input<string | null>(null);
  readonly value = model<string>('');
  protected readonly open = signal(false);
  protected readonly current = computed<ChoiceOption>(() => this.options().find((o) => o.id === this.value()) ?? this.options()[0] ?? { id: '', label: '' });

  protected pick(id: string): void {
    this.value.set(id);
    this.open.set(false);
  }

  protected onFocusOut(event: FocusEvent): void {
    const host = event.currentTarget as HTMLElement;
    if (!host.contains(event.relatedTarget as Node | null)) {
      this.open.set(false);
    }
  }
}
