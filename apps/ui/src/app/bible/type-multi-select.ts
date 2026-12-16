import { Component, ElementRef, inject, input, model, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { SHEET_TYPE_ICONS } from './sheet-type-icons';

/** Drop-down to tick several sheet types, each option with its icon and count. Stays open while picking. */
@Component({
  selector: 'wyon-type-multi-select',
  imports: [TranslocoPipe],
  host: {
    '(keydown.escape)': 'open.set(false)',
    '(focusout)': 'onFocusOut($event)',
    '(document:click)': 'onDocumentClick($event)',
  },
  template: `
    <button type="button" class="btn type-select-button" aria-haspopup="listbox" [attr.aria-expanded]="open()" [attr.aria-label]="label()" (click)="open.set(!open())" data-testid="filter-types">
      <span class="grow">
        @if (value().size === 0) {
          {{ label() }}
        } @else {
          {{ 'bible.types-selected' | transloco: { count: value().size } }}
        }
      </span>
      <span aria-hidden="true">&#9662;</span>
    </button>
    @if (open()) {
      <ul class="plain type-select-list" role="listbox" aria-multiselectable="true" [attr.aria-label]="label()">
        @for (type of types(); track type) {
          <li role="option" [attr.aria-selected]="value().has(type)">
            <button type="button" class="btn ghost" (click)="toggle(type)" [attr.data-testid]="'filter-type-' + type">
              <svg class="nav-icon" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="icons[type]" /></svg>
              <span class="grow">{{ 'sheet.type.' + type | transloco }}</span>
              <span class="muted small">{{ counts()[type] ?? 0 }}</span>
            </button>
          </li>
        }
      </ul>
    }
  `,
})
export class TypeMultiSelect {
  readonly types = input.required<readonly string[]>();
  readonly label = input('');
  readonly counts = input<Readonly<Record<string, number>>>({});
  readonly value = model<ReadonlySet<string>>(new Set());
  protected readonly open = signal(false);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly icons: Readonly<Record<string, string>> = SHEET_TYPE_ICONS;

  protected toggle(type: string): void {
    const next = new Set(this.value());
    if (!next.delete(type)) {
      next.add(type);
    }
    this.value.set(next);
  }

  protected onFocusOut(event: FocusEvent): void {
    const host = event.currentTarget as HTMLElement;
    if (!host.contains(event.relatedTarget as Node | null)) {
      this.open.set(false);
    }
  }

  protected onDocumentClick(event: MouseEvent): void {
    if (this.open() && !this.host.nativeElement.contains(event.target as Node | null)) {
      this.open.set(false);
    }
  }
}
