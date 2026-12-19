import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { BibleStore } from '../../bible/bible-store';
import { fold } from '../palette/command-palette';
import { SheetCard } from './sheet-card';
import { matchSegments } from './match-segments';
import { SheetPanelService } from './sheet-panel.service';
import { Button } from '../../shared/ui/button';

/**
 * Sheet panel (sheet-panel.md), embeddable anywhere: `<wyon-sheet-panel />`. All state lives in
 * {@link SheetPanelService}, so a screen only has to call `showForText` / `open` and place the component
 * (the shell already places one at the side the author chose).
 */
@Component({
  selector: 'wyon-sheet-panel',
  imports: [Button, RouterLink, SheetCard, TranslocoPipe],
  template: `
    <section
      class="sheet-panel"
      [attr.aria-label]="'panel.title' | transloco"
      (dragover)="onPanelDragOver($event)"
      (drop)="onPanelDrop($event)"
      data-testid="sheet-panel"
    >
      <a wyon-button class="panel-map" routerLink="/bible/map" data-testid="panel-map">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <circle cx="5" cy="6" r="2" />
          <circle cx="19" cy="6" r="2" />
          <circle cx="12" cy="18" r="2" />
          <path d="M7 6h10M6.5 7.7l4.5 8.6M17.5 7.7l-4.5 8.6" />
        </svg>
        {{ 'bible.map' | transloco }}
      </a>
      <div class="row">
        <h2 class="grow">{{ 'panel.title' | transloco }}</h2>
        @if (panel.entries().length > 0) {
          <button type="button" wyon-button variant="ghost" size="sm" class="toggle-all" (click)="panel.toggleAll()" data-testid="panel-toggle-all">
            @if (panel.anyExpanded()) {
              <svg viewBox="0 0 24 24" aria-hidden="true" data-testid="icon-collapse-all"><path d="M7 4l5 5 5-5M7 20l5-5 5 5" /></svg>
            } @else {
              <svg viewBox="0 0 24 24" aria-hidden="true" data-testid="icon-expand-all"><path d="M7 9l5-5 5 5M7 15l5 5 5-5" /></svg>
            }
            {{ (panel.anyExpanded() ? 'bible.collapse-all' : 'bible.expand-all') | transloco }}
          </button>
        }
      </div>
      <div class="search">
        <input
          type="search"
          [attr.aria-label]="'panel.search' | transloco"
          [placeholder]="'panel.search' | transloco"
          [value]="query()"
          (input)="onQuery($event)"
          data-testid="panel-search"
        />
        @if (suggestions().length) {
          <ul class="plain type-select-list suggestions" role="listbox" [attr.aria-label]="'panel.search' | transloco" data-testid="panel-suggestions">
            @for (s of suggestions(); track s.id) {
              <li role="option">
                <button type="button" wyon-button variant="ghost" class="suggestion" (click)="pick(s.id)" data-testid="panel-suggestion">
                  <span class="grow suggestion-title">
                    @for (seg of segments(s.title); track $index) {
                      @if (seg.match) {<strong data-testid="suggestion-match">{{ seg.text }}</strong>} @else {<span>{{ seg.text }}</span>}
                    }
                  </span>
                  <span class="muted small">{{ 'sheet.type.' + s.type | transloco }}</span>
                </button>
              </li>
            }
          </ul>
        }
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
        <p class="muted" data-testid="panel-empty">{{ 'panel.empty' | transloco }}</p>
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

  protected onQuery(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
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
