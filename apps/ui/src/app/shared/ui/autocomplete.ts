import { NgTemplateOutlet } from '@angular/common';
import { Component, TemplateRef, booleanAttribute, contentChild, input, linkedSignal, model, output } from '@angular/core';
import { Button } from './button';
import { Empty } from './empty';

let nextId = 0;

/**
 * Text field with keyboard suggestions: Up and Down move (wrapping), Enter picks. The row content is the
 * projected `<ng-template let-item>`; filtering stays with the caller, which follows `query`.
 *
 * By default the list is part of the flow, the first row is active and the field takes the focus of a
 * surrounding dialog. `popup` floats the list under the field (the parent must be positioned): nothing is
 * active until an arrow key, Enter then takes the first row, and Escape empties the field.
 */
@Component({
  selector: 'wyon-autocomplete',
  imports: [Empty, Button, NgTemplateOutlet],
  template: `
    <input
      [type]="popup() ? 'search' : 'text'"
      [class.large]="large()"
      role="combobox"
      [attr.data-autofocus]="popup() ? null : ''"
      [attr.aria-expanded]="!popup() || items().length > 0"
      [attr.aria-controls]="listId"
      [attr.aria-activedescendant]="items()[active()] ? listId + '-' + active() : null"
      [attr.aria-label]="label()"
      [placeholder]="label()"
      [value]="query()"
      (input)="onInput($event)"
      (keydown)="onKey($event)"
      [attr.data-testid]="testId() || null"
    />
    @if (!popup() || items().length > 0) {
      <ul [id]="listId" role="listbox" [class.popup]="popup()" [attr.aria-label]="label()" [attr.data-testid]="listTestId() || null">
        @for (item of items(); track item.id; let i = $index) {
          @if (popup()) {
            <li role="option" [id]="listId + '-' + i" [attr.aria-selected]="i === active()">
              <button type="button" wyon-button variant="ghost" [class.active]="i === active()" (click)="chosen.emit(item)" [attr.data-testid]="optionTestId() || null">
                <ng-container *ngTemplateOutlet="row(); context: { $implicit: item }" />
              </button>
            </li>
          } @else {
            <li
              role="option"
              [id]="listId + '-' + i"
              [class.active]="i === active()"
              [attr.aria-selected]="i === active()"
              (click)="chosen.emit(item)"
              [attr.data-testid]="optionTestId() || null"
            >
              <ng-container *ngTemplateOutlet="row(); context: { $implicit: item }" />
            </li>
          }
        } @empty {
          <li wyon-empty [attr.data-testid]="emptyTestId() || null">{{ emptyText() }}</li>
        }
      </ul>
    }
  `,
  styles: `
    :host { display: contents; }
    input.large { width: 100%; box-sizing: border-box; font-size: 1.1rem; }
    ul { list-style: none; margin: 0.5rem 0 0; padding: 0; max-height: 50vh; overflow: auto; }
    li { display: flex; gap: 0.5rem; align-items: center; padding: 0.4rem 0.6rem; border-radius: var(--radius); cursor: pointer; }
    li.active { background: var(--accent-soft); color: var(--accent); }
    li.active ::ng-deep :is(.muted, kbd) { color: inherit; }

    ul.popup {
      position: absolute; z-index: 20; left: 0; right: 0; margin-top: 0.2rem; padding: 0.25rem; max-height: none; overflow: visible; overflow-wrap: anywhere;
      background: var(--bg); border: 1px solid var(--border); border-radius: var(--radius); box-shadow: 0 4px 14px rgba(0, 0, 0, 0.12);
    }
    ul.popup li { display: list-item; gap: normal; align-items: normal; padding: 0; border-radius: 0; cursor: auto; }
    ul.popup li > button { width: 100%; display: flex; justify-content: space-between; gap: 0.5rem; text-align: left; padding: 0.4rem 0.6rem; border-radius: calc(var(--radius) - 2px); }
    ul.popup li > button:hover, ul.popup li > button:focus-visible, ul.popup li > button.active { background: var(--surface); outline: none; }
    ul.popup ::ng-deep strong { font-weight: 700; }
  `,
})
export class Autocomplete<T extends { readonly id: string }> {
  readonly items = input.required<readonly T[]>();
  /** Accessible name and placeholder of the field. */
  readonly label = input.required<string>();
  readonly query = model('');
  readonly popup = input(false, { transform: booleanAttribute });
  readonly large = input(false, { transform: booleanAttribute });
  /** Shown in the flow list when nothing matches. */
  readonly emptyText = input('');
  readonly testId = input('');
  readonly listTestId = input('');
  readonly optionTestId = input('');
  readonly emptyTestId = input('');
  readonly chosen = output<T>();

  protected readonly row = contentChild.required(TemplateRef);
  protected readonly listId = `wyon-autocomplete-${++nextId}`;
  protected readonly active = linkedSignal<string, number>({ source: this.query, computation: () => (this.popup() ? -1 : 0) });

  protected onInput(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
  }

  protected onKey(event: KeyboardEvent): void {
    const count = this.items().length;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      this.active.update((i) => (count === 0 ? i : i < 0 && step < 0 ? count - 1 : (i + step + count) % count));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const item = this.items()[Math.max(0, this.active())];
      if (item) {
        this.chosen.emit(item);
      }
    } else if (event.key === 'Escape' && this.popup() && this.query() !== '') {
      event.preventDefault();
      event.stopPropagation();
      this.query.set('');
    }
  }
}
