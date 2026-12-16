import { Component, input, model, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import type { SheetType } from '@wyon/core';
import { SHEET_TYPE_ICONS } from './sheet-type-icons';

/** Drop-down to pick a sheet type, each option with its icon (a native select cannot draw them). */
@Component({
  selector: 'wyon-type-select',
  imports: [TranslocoPipe],
  host: { '(keydown.escape)': 'open.set(false)', '(focusout)': 'onFocusOut($event)' },
  template: `
    <button type="button" class="btn type-select-button" aria-haspopup="listbox" [attr.aria-expanded]="open()" [attr.aria-label]="label()" (click)="open.set(!open())" data-testid="create-type" [attr.data-value]="value()">
      <svg class="nav-icon" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="icons[value()]" /></svg>
      <span class="grow">{{ 'sheet.type.' + value() | transloco }}</span>
      <span aria-hidden="true">&#9662;</span>
    </button>
    @if (open()) {
      <ul class="plain type-select-list" role="listbox" [attr.aria-label]="label()">
        @for (type of types(); track type) {
          <li role="option" [attr.aria-selected]="type === value()">
            <button type="button" class="btn ghost" (click)="pick(type)" [attr.data-testid]="'create-type-' + type">
              <svg class="nav-icon" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="icons[type]" /></svg>
              {{ 'sheet.type.' + type | transloco }}
            </button>
          </li>
        }
      </ul>
    }
  `,
})
export class TypeSelect {
  readonly types = input.required<readonly SheetType[]>();
  readonly label = input('');
  readonly value = model.required<SheetType>();
  protected readonly open = signal(false);
  protected readonly icons = SHEET_TYPE_ICONS;

  protected pick(type: SheetType): void {
    this.value.set(type);
    this.open.set(false);
  }

  protected onFocusOut(event: FocusEvent): void {
    const host = event.currentTarget as HTMLElement;
    if (!host.contains(event.relatedTarget as Node | null)) {
      this.open.set(false);
    }
  }
}
