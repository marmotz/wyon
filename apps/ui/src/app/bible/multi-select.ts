import { Component, ElementRef, inject, input, model, signal } from '@angular/core';

export interface MultiSelectOption {
  id: string;
  label: string;
  /** SVG path of an optional icon. */
  icon?: string;
  count?: number;
}

/** Drop-down to tick several options, each with a check box and an optional icon and count. Stays open while picking. */
@Component({
  selector: 'wyon-multi-select',
  host: {
    '(keydown.escape)': 'open.set(false)',
    '(focusout)': 'onFocusOut($event)',
    '(document:click)': 'onDocumentClick($event)',
  },
  template: `
    <button type="button" class="btn type-select-button" aria-haspopup="listbox" [attr.aria-expanded]="open()" [attr.aria-label]="label()" (click)="open.set(!open())" [attr.data-testid]="'filter-' + name()">
      <span class="grow">{{ value().size === 0 ? label() : summary() }}</span>
    </button>
    @if (open()) {
      <ul class="plain type-select-list" role="listbox" aria-multiselectable="true" [attr.aria-label]="label()">
        @for (option of options(); track option.id) {
          <li role="option" [attr.aria-selected]="value().has(option.id)">
            <button type="button" class="btn ghost" (click)="toggle(option.id)" [attr.data-testid]="'filter-' + name() + '-' + option.id">
              <span class="multi-check" aria-hidden="true">
                @if (value().has(option.id)) {
                  <svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
                }
              </span>
              @if (option.icon) {
                <svg class="nav-icon" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="option.icon" /></svg>
              }
              <span class="grow">{{ option.label }}</span>
              <span class="muted small">{{ option.count ?? 0 }}</span>
            </button>
          </li>
        }
      </ul>
    }
  `,
})
export class MultiSelect {
  readonly options = input.required<readonly MultiSelectOption[]>();
  /** Used to build the test ids: `filter-<name>` for the trigger, `filter-<name>-<id>` for an option. */
  readonly name = input.required<string>();
  /** Trigger text while nothing is ticked. */
  readonly label = input('');
  /** Trigger text once something is ticked. */
  readonly summary = input('');
  readonly value = model<ReadonlySet<string>>(new Set());
  protected readonly open = signal(false);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected toggle(id: string): void {
    const next = new Set(this.value());
    if (!next.delete(id)) {
      next.add(id);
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
