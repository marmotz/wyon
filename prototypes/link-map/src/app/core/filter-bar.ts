import { Component, computed, inject } from '@angular/core';
import { CARD_TYPES, CardType } from './card.model';
import { LinkMapStore } from './link-map.store';

@Component({
  selector: 'app-filter-bar',
  template: `
    <div class="bar">
      @for (type of types; track type) {
        <button
          type="button"
          [class.active]="store.filters().types.has(type)"
          [attr.aria-pressed]="store.filters().types.has(type)"
          (click)="store.toggleType(type)"
        >
          {{ type }}
        </button>
      }
      <input
        type="search"
        placeholder="Search title"
        aria-label="Search title"
        [value]="store.filters().text"
        (input)="onText($event)"
      />
      <select aria-label="Linked to" [value]="store.filters().linkedTo ?? ''" (change)="onLinked($event)">
        <option value="">Linked to: anyone</option>
        @for (card of store.cards(); track card.id) {
          <option [value]="card.id">{{ card.title }}</option>
        }
      </select>
      <button type="button" (click)="store.resetFilters()">Reset</button>
      <span class="count">{{ summary() }}</span>
    </div>
  `,
  styles: `
    .bar {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
      align-items: center;
      padding: 0.5rem;
      background: #f4f4f6;
      border-bottom: 1px solid #d0d0d6;
    }
    button.active {
      background: #2563eb;
      color: white;
    }
    .count {
      margin-left: auto;
      font-variant-numeric: tabular-nums;
    }
  `,
})
export class FilterBar {
  protected readonly store = inject(LinkMapStore);
  protected readonly types: readonly CardType[] = CARD_TYPES;

  protected readonly summary = computed(
    () => `${this.store.visibleCards().length}/${this.store.cards().length} cards, ${this.store.visibleLinks().length}/${this.store.links().length} links`,
  );

  protected onText(event: Event): void {
    this.store.setText((event.target as HTMLInputElement).value);
  }

  protected onLinked(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.store.setLinkedTo(value === '' ? null : value);
  }
}
