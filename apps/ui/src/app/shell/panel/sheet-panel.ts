import { Component, ElementRef, afterRenderEffect, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { BibleStore } from '../../bible/bible-store';
import { SheetCard } from './sheet-card';
import { fold, matchSegments } from '../../shared/ui/match-segments';
import { SheetPanelService } from './sheet-panel.service';
import { Autocomplete } from '../../shared/ui/autocomplete';
import { Button } from '../../shared/ui/button';
import { Icon } from '../../shared/ui/icon';
import { ToggleAll } from '../../shared/ui/toggle-all';
import { Empty } from '../../shared/ui/empty';

/**
 * Sheet panel (sheet-panel.md), embeddable anywhere: `<wyon-sheet-panel />`. All state lives in
 * {@link SheetPanelService}, so a screen only has to call `showForText` / `open` and place the component
 * (the shell already places one at the side the author chose).
 */
@Component({
  selector: 'wyon-sheet-panel',
  imports: [Empty, ToggleAll, Icon, Autocomplete, Button, RouterLink, SheetCard, TranslocoPipe],
  template: `
    <section
      class="sheet-panel"
      [attr.aria-label]="'panel.title' | transloco"
      (dragover)="onPanelDragOver($event)"
      (drop)="onPanelDrop($event)"
      data-testid="sheet-panel"
    >
      <a wyon-button class="panel-map" routerLink="/bible/map" data-testid="panel-map">
        <svg wyon-icon name="map" width="16" height="16" thickness="2"></svg>
        {{ 'bible.map' | transloco }}
      </a>
      <div class="row">
        <h2 class="grow">{{ 'panel.title' | transloco }}</h2>
        @if (panel.entries().length > 0) {
          <wyon-toggle-all [expanded]="panel.anyExpanded()" (toggled)="panel.toggleAll()" testId="panel-toggle-all" />
        }
      </div>
      <div class="search">
        <wyon-autocomplete
          popup
          [items]="suggestions()"
          [label]="'panel.search' | transloco"
          [query]="query()"
          (queryChange)="onQuery($event)"
          (chosen)="pick($event.id)"
          testId="panel-search"
          listTestId="panel-suggestions"
          optionTestId="panel-suggestion"
        >
          <ng-template let-s>
            <span class="grow suggestion-title">
              @for (seg of segments(s.title); track $index) {
                @if (seg.match) {<strong data-testid="suggestion-match">{{ seg.text }}</strong>} @else {<span>{{ seg.text }}</span>}
              }
            </span>
            <span class="muted small">{{ 'sheet.type.' + s.type | transloco }}</span>
          </ng-template>
        </wyon-autocomplete>
      </div>
      @for (entry of panel.entries(); track entry.id) {
        <wyon-sheet-card
          [entry]="entry"
          [dragging]="dragId() === entry.id"
          [dropHint]="hint()?.id === entry.id ? hint()!.edge : null"
          (dragStarted)="dragId.set(entry.id)"
          (dragOver)="onDragOver($event, entry.id)"
          (dropped)="onDrop($event, entry.id)"
          (dragEnded)="onDragEnd()"
        />
      } @empty {
        <p wyon-empty data-testid="panel-empty">{{ 'panel.empty' | transloco }}</p>
      }
    </section>
  `,
})
export class SheetPanel {
  protected readonly panel = inject(SheetPanelService);
  private readonly bible = inject(BibleStore);
  protected readonly query = signal('');
  protected readonly dragId = signal<string | null>(null);
  protected readonly hint = signal<{ id: string; edge: 'before' | 'after' } | null>(null);

  constructor() {
    const host: ElementRef<HTMLElement> = inject(ElementRef);
    // The card opened may be far down the list, or already there: bring it to the eyes of the author.
    afterRenderEffect(() => {
      const request = this.panel.toReveal();
      if (!request) return;
      host.nativeElement.querySelector(`[data-testid="panel-card-${request.id}"]`)?.scrollIntoView?.({ block: 'start' });
      this.panel.toReveal.set(null);
    });
  }

  protected readonly suggestions = computed(() => {
    const needle = fold(this.query()).trim();
    if (needle === '') {
      return [];
    }
    const open = new Set(this.panel.entries().map((e) => e.id));
    return this.bible
      .sheets()
      .filter((s) => !open.has(s.id) && fold(s.title).includes(needle))
      .slice(0, 8);
  });

  protected segments(title: string) {
    return matchSegments(title, this.query());
  }

  protected onQuery(value: string): void {
    this.query.set(value);
    if (!this.bible.loaded()) {
      void this.bible.load();
    }
  }

  protected pick(id: string): void {
    this.panel.open(id);
    this.query.set('');
  }

  protected onDragOver(event: DragEvent, id: string): void {
    const dragged = this.dragId();
    if (dragged === null) {
      return;
    }
    if (dragged === id) {
      // Back over itself: nothing would move, so no indicator.
      this.hint.set(null);
      return;
    }
    event.preventDefault();
    // Dropping on a card puts the dragged one on its far side: after it when moving down, before it when moving up.
    const order = this.panel.entries().map((e) => e.id);
    this.hint.set({ id, edge: order.indexOf(dragged) < order.indexOf(id) ? 'after' : 'before' });
  }

  /** Dragging over the panel but not over a card (a gap, below the list): the dragged card goes to the nearest end. */
  protected onPanelDragOver(event: DragEvent): void {
    const target = this.endTarget(event);
    if (target === null) {
      return;
    }
    event.preventDefault();
    const dragged = this.dragId();
    const order = this.panel.entries().map((e) => e.id);
    const atEnd = target.edge === 'after' && order[order.length - 1] === dragged;
    const atStart = target.edge === 'before' && order[0] === dragged;
    this.hint.set(atEnd || atStart ? null : target);
  }

  protected onPanelDrop(event: DragEvent): void {
    const dragged = this.dragId();
    const target = this.endTarget(event);
    if (dragged === null || target === null) {
      return;
    }
    event.preventDefault();
    this.onDragEnd();
    this.panel.moveTo(dragged, target.id, target.edge);
  }

  private endTarget(event: DragEvent): { id: string; edge: 'before' | 'after' } | null {
    const dragged = this.dragId();
    if (dragged === null || (event.target as Element | null)?.closest('wyon-sheet-card')) {
      return null;
    }
    const entries = this.panel.entries();
    const cards = Array.from((event.currentTarget as HTMLElement).querySelectorAll('wyon-sheet-card'));
    const first = entries[0];
    const last = entries[entries.length - 1];
    if (!first || !last || cards.length === 0) {
      return null;
    }
    const above = event.clientY < cards[0]!.getBoundingClientRect().top;
    return above ? { id: first.id, edge: 'before' } : { id: last.id, edge: 'after' };
  }

  protected onDrop(event: DragEvent, id: string): void {
    event.preventDefault();
    const dragged = this.dragId();
    const edge = this.hint()?.id === id ? this.hint()!.edge : 'after';
    this.onDragEnd();
    if (dragged !== null) {
      this.panel.moveTo(dragged, id, edge);
    }
  }

  protected onDragEnd(): void {
    this.dragId.set(null);
    this.hint.set(null);
  }
}
