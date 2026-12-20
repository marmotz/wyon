import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { SHEET_TYPES } from '@wyon/core';
import { Card } from '../../shared/ui/card';
import { Empty } from '../../shared/ui/empty';
import { Icon } from '../../shared/ui/icon';
import { PageHeader } from '../../shared/ui/page-header';
import { SheetAvatar } from '../sheet-avatar';
import { SHEET_TYPE_ICONS } from '../sheet-type-icons';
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
  imports: [List, Button, Card, Empty, Icon, PageHeader, RouterLink, TranslocoPipe, LinkMapCanvas, Select, DeleteButton, SheetAvatar],
  template: `
    <section class="map-page" data-testid="link-map">
      <header class="map-head">
        <wyon-page-header [heading]="'bible.map' | transloco" actions>
          <a wyon-button size="sm" routerLink="/bible">&larr; {{ 'nav.bible' | transloco }}</a>
        </wyon-page-header>

        <div class="map-filters" role="group" [attr.aria-label]="'bible.filters' | transloco">
          <div class="row wrap">
            <input type="search" [attr.aria-label]="'bible.search' | transloco" [placeholder]="'bible.search' | transloco" [value]="store.filters().text" (input)="store.setText(value($event))" data-testid="map-filter-text" />
            <wyon-select [label]="'map.linked-to' | transloco" [options]="cardOptions()" [emptyLabel]="'map.linked-any' | transloco" [value]="store.filters().linkedTo ?? ''" (picked)="onLinkedTo($event)" testId="map-filter-linked" />
            @if (filtering()) {
              <button type="button" wyon-button variant="ghost" size="sm" (click)="store.resetFilters()" data-testid="map-filter-reset">{{ 'bible.reset' | transloco }}</button>
            }
          </div>
          <div class="row wrap map-types">
            @for (t of typeFilters(); track t.type) {
              <button type="button" wyon-button size="sm" [attr.aria-pressed]="store.filters().types.has(t.type)" (click)="store.toggleType(t.type)" [attr.data-testid]="'map-filter-' + t.type">
                <svg wyon-icon [d]="t.icon"></svg>
                <span>{{ 'sheet.type.' + t.type | transloco }}</span>
                <span class="count">{{ t.count }}</span>
              </button>
            }
            <span class="muted small map-summary" data-testid="map-summary">
              {{ 'map.summary' | transloco: { cards: store.visibleCards().length, total: store.cards().length, links: store.visibleLinks().length } }}
            </span>
          </div>
        </div>
      </header>

      <div class="map-body">
        <wyon-link-map-canvas />
        @if (store.visibleCards().length === 0) {
          <p wyon-empty class="map-empty" data-testid="map-empty">{{ (store.cards().length === 0 ? 'bible.empty' : 'map.no-match') | transloco }}</p>
        } @else {
          <p class="muted small map-hint">{{ 'map.hint' | transloco }}</p>
        }
        @if (store.selected(); as card) {
          <aside wyon-card class="map-inspector" [attr.aria-label]="'map.inspector' | transloco" data-testid="map-inspector">
            <div class="map-inspector-head">
              <wyon-sheet-avatar [sheet]="card" />
              <div class="grow">
                <h2>{{ card.title }}</h2>
                <span class="muted small">{{ 'sheet.type.' + card.type | transloco }}</span>
              </div>
              <button type="button" wyon-button icon [attr.aria-label]="'panel.close' | transloco" (click)="store.select(null)" data-testid="map-close">
                <svg wyon-icon name="close"></svg>
              </button>
            </div>
            <div class="row wrap">
              <a wyon-button variant="primary" size="sm" [routerLink]="['/bible/sheets', card.id]">{{ 'panel.edit' | transloco }}</a>
              <button type="button" wyon-button size="sm" (click)="panel.open(card.id)" data-testid="map-open-panel">{{ 'sheet.open-in-panel' | transloco }}</button>
              <button type="button" wyon-button size="sm" (click)="store.setLinkedTo(card.id)" data-testid="map-only-linked">{{ 'map.only-linked' | transloco }}</button>
            </div>
            <h3>{{ 'sheet.links' | transloco }}</h3>
            <ul wyon-list variant="lines" data-testid="map-links">
              @for (l of store.selectedLinks(); track l.id) {
                <li class="row deletable">
                  <span class="grow">{{ titleOf(l.otherId) }} @if (l.label) { <span class="muted small">({{ l.label }})</span> }</span>
                  <wyon-delete-button [label]="'sheet.link-remove' | transloco" (pressed)="store.disconnect(l.source, l.target)" testId="map-unlink" />
                </li>
              } @empty {
                <li wyon-empty class="small">{{ 'sheet.no-links' | transloco }}</li>
              }
            </ul>
            <wyon-select [label]="'sheet.link-add' | transloco" [options]="linkableOptions()" value="" [placeholder]="'sheet.link-add' | transloco" (picked)="onLinkTo($event, card.id)" testId="map-link-to" />
          </aside>
        }
      </div>
    </section>
  `,
})
export class LinkMapPage {
  protected readonly store = inject(LinkMapStore);
  protected readonly panel = inject(SheetPanelService);
  /** One toggle per sheet type in use, and per type still filtered on. */
  protected readonly typeFilters = computed(() => {
    const cards = this.store.cards();
    const selected = this.store.filters().types;
    return SHEET_TYPES.map((type) => ({ type, icon: SHEET_TYPE_ICONS[type], count: cards.filter((c) => c.type === type).length })).filter(
      (t) => t.count > 0 || selected.has(t.type),
    );
  });

  protected readonly filtering = computed(() => {
    const f = this.store.filters();
    return f.types.size > 0 || f.text !== '' || f.linkedTo !== null;
  });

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
