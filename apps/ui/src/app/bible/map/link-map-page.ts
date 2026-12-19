import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { SHEET_TYPES } from '@wyon/core';
import { DeleteButton } from '../../shared/ui/delete-button';
import { Select, type SelectOption } from '../../shared/ui/select';
import { SheetPanelService } from '../../shell/panel/sheet-panel.service';
import { LinkMapCanvas } from './link-map-canvas';
import { LinkMapStore } from './link-map.store';
import { Button } from '../../shared/ui/button';
import { List } from '../../shared/ui/list';

/** Link map space (D60, D65): all sheets as cards, lines for links, filters, and a small inspector. */
@Component({
  selector: 'wyon-link-map-page',
  imports: [List, Button, RouterLink, TranslocoPipe, LinkMapCanvas, Select, DeleteButton],
  template: `
    <section class="map-page" data-testid="link-map">
      <div class="filters row wrap" role="group" [attr.aria-label]="'bible.filters' | transloco">
        <a routerLink="/bible">&larr; {{ 'nav.bible' | transloco }}</a>
        @for (type of types; track type) {
          <button type="button" wyon-button [attr.aria-pressed]="store.filters().types.has(type)" (click)="store.toggleType(type)" [attr.data-testid]="'map-filter-' + type">
            {{ 'sheet.type.' + type | transloco }}
          </button>
        }
        <input type="search" [attr.aria-label]="'bible.search' | transloco" [placeholder]="'bible.search' | transloco" [value]="store.filters().text" (input)="store.setText(value($event))" data-testid="map-filter-text" />
        <wyon-select [label]="'map.linked-to' | transloco" [options]="cardOptions()" [emptyLabel]="'map.linked-any' | transloco" [value]="store.filters().linkedTo ?? ''" (picked)="onLinkedTo($event)" testId="map-filter-linked" />
        <button type="button" wyon-button variant="ghost" (click)="store.resetFilters()" data-testid="map-filter-reset">{{ 'bible.reset' | transloco }}</button>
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
              <a wyon-button [routerLink]="['/bible/sheets', card.id]">{{ 'panel.edit' | transloco }}</a>
              <button type="button" wyon-button (click)="panel.open(card.id)" data-testid="map-open-panel">{{ 'sheet.open-in-panel' | transloco }}</button>
              <button type="button" wyon-button (click)="store.setLinkedTo(card.id)" data-testid="map-only-linked">{{ 'map.only-linked' | transloco }}</button>
            </div>
            <ul wyon-list variant="lines" data-testid="map-links">
              @for (l of store.selectedLinks(); track l.id) {
                <li class="row deletable">
                  <span class="grow">{{ titleOf(l.otherId) }} @if (l.label) { <span class="muted small">({{ l.label }})</span> }</span>
                  <wyon-delete-button [label]="'sheet.link-remove' | transloco" (pressed)="store.disconnect(l.source, l.target)" testId="map-unlink" />
                </li>
              } @empty {
                <li class="muted">{{ 'sheet.no-links' | transloco }}</li>
              }
            </ul>
            <wyon-select [label]="'sheet.link-add' | transloco" [options]="linkableOptions()" value="" [placeholder]="'sheet.link-add' | transloco" (picked)="onLinkTo($event, card.id)" testId="map-link-to" />
            <button type="button" wyon-button variant="ghost" (click)="store.select(null)">{{ 'panel.close' | transloco }}</button>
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

  protected readonly cardOptions = computed<SelectOption[]>(() => this.store.cards().map((c) => ({ id: c.id, label: c.title })));
  protected readonly linkableOptions = computed<SelectOption[]>(() => this.linkable().map((c) => ({ id: c.id, label: c.title })));

  constructor() {
    void this.store.load();
  }

  protected value(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  protected titleOf(id: string): string {
    return this.store.cards().find((c) => c.id === id)?.title ?? id;
  }

  protected onLinkedTo(value: string): void {
    this.store.setLinkedTo(value === '' ? null : value);
  }

  protected onLinkTo(to: string, from: string): void {
    if (to !== '') {
      void this.store.connect(from, to);
    }
  }
}
