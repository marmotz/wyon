import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { SHEET_TYPES } from '@wyon/core';
import { SheetPanelService } from '../../shell/panel/sheet-panel.service';
import { LinkMapCanvas } from './link-map-canvas';
import { LinkMapStore } from './link-map.store';

/** Link map space (D60, D65): all sheets as cards, lines for links, filters, and a small inspector. */
@Component({
  selector: 'wyon-link-map-page',
  imports: [RouterLink, TranslocoPipe, LinkMapCanvas],
  template: `
    <section class="map-page" data-testid="link-map">
      <div class="filters row wrap" role="group" [attr.aria-label]="'bible.filters' | transloco">
        <a routerLink="/bible">&larr; {{ 'nav.bible' | transloco }}</a>
        @for (type of types; track type) {
          <button type="button" class="btn chip-btn" [attr.aria-pressed]="store.filters().types.has(type)" (click)="store.toggleType(type)" [attr.data-testid]="'map-filter-' + type">
            {{ 'sheet.type.' + type | transloco }}
          </button>
        }
        <input type="search" [attr.aria-label]="'bible.search' | transloco" [placeholder]="'bible.search' | transloco" [value]="store.filters().text" (input)="store.setText(value($event))" data-testid="map-filter-text" />
        <select [attr.aria-label]="'map.linked-to' | transloco" (change)="onLinkedTo($event)" data-testid="map-filter-linked">
          <option value="">{{ 'map.linked-any' | transloco }}</option>
          @for (c of store.cards(); track c.id) {
            <option [value]="c.id" [selected]="store.filters().linkedTo === c.id">{{ c.title }}</option>
          }
        </select>
        <button type="button" class="btn ghost" (click)="store.resetFilters()" data-testid="map-filter-reset">{{ 'bible.reset' | transloco }}</button>
        <span class="muted small" data-testid="map-summary">
          {{ 'map.summary' | transloco: { cards: store.visibleCards().length, total: store.cards().length, links: store.visibleLinks().length } }}
        </span>
      </div>

      <div class="map-body">
        <wyon-link-map-canvas />
        @if (store.selected(); as card) {
          <aside class="map-inspector" [attr.aria-label]="'map.inspector' | transloco" data-testid="map-inspector">
            <h2>{{ card.title }}</h2>
            <div class="row wrap">
              <a class="btn" [routerLink]="['/bible/sheets', card.id]">{{ 'panel.edit' | transloco }}</a>
              <button type="button" class="btn" (click)="panel.open(card.id)" data-testid="map-open-panel">{{ 'sheet.open-in-panel' | transloco }}</button>
              <button type="button" class="btn" (click)="store.setLinkedTo(card.id)" data-testid="map-only-linked">{{ 'map.only-linked' | transloco }}</button>
            </div>
            <ul class="plain list" data-testid="map-links">
              @for (l of store.selectedLinks(); track l.id) {
                <li class="row">
                  <span class="grow">{{ titleOf(l.otherId) }} @if (l.label) { <span class="muted small">({{ l.label }})</span> }</span>
                  <button type="button" class="btn danger" (click)="store.disconnect(l.source, l.target)" data-testid="map-unlink">{{ 'sheet.link-remove' | transloco }}</button>
                </li>
              } @empty {
                <li class="muted">{{ 'sheet.no-links' | transloco }}</li>
              }
            </ul>
            <select [attr.aria-label]="'sheet.link-add' | transloco" (change)="onLinkTo($event, card.id)" data-testid="map-link-to">
              <option value="">{{ 'sheet.link-add' | transloco }}</option>
              @for (c of linkable(); track c.id) {
                <option [value]="c.id">{{ c.title }}</option>
              }
            </select>
            <button type="button" class="btn ghost" (click)="store.select(null)">{{ 'panel.close' | transloco }}</button>
          </aside>
        }
      </div>
    </section>
  `,
})
export class LinkMapPage {
  protected readonly store = inject(LinkMapStore);
  protected readonly panel = inject(SheetPanelService);
  protected readonly types = SHEET_TYPES;

  protected readonly linkable = computed(() => {
    const id = this.store.selectedId();
    return this.store.cards().filter((c) => c.id !== id && !this.store.hasLink(id ?? '', c.id));
  });

  constructor() {
    void this.store.load();
  }

  protected value(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  protected titleOf(id: string): string {
    return this.store.cards().find((c) => c.id === id)?.title ?? id;
  }

  protected onLinkedTo(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.store.setLinkedTo(value === '' ? null : value);
  }

  protected onLinkTo(event: Event, from: string): void {
    const select = event.target as HTMLSelectElement;
    if (select.value !== '') {
      void this.store.connect(from, select.value);
      select.value = '';
    }
  }
}
