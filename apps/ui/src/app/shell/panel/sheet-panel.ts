import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { BibleStore } from '../../bible/bible-store';
import { fold } from '../palette/command-palette';
import { SheetCard } from './sheet-card';
import { SheetPanelService } from './sheet-panel.service';

/**
 * Sheet panel (sheet-panel.md), embeddable anywhere: `<wyon-sheet-panel />`. All state lives in
 * {@link SheetPanelService}, so a screen only has to call `showForText` / `open` and place the component
 * (the shell already places one at the side the author chose).
 */
@Component({
  selector: 'wyon-sheet-panel',
  imports: [RouterLink, SheetCard, TranslocoPipe],
  template: `
    <section class="sheet-panel" [attr.aria-label]="'panel.title' | transloco" data-testid="sheet-panel">
      <a class="btn panel-map" routerLink="/bible/map" data-testid="panel-map">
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
        <button type="button" class="btn ghost" (click)="panel.hide()" [attr.aria-label]="'panel.hide' | transloco" data-testid="panel-hide">&times;</button>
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
          <ul class="plain suggestions" data-testid="panel-suggestions">
            @for (s of suggestions(); track s.id) {
              <li>
                <button type="button" class="btn link" (click)="pick(s.id)" data-testid="panel-suggestion">
                  {{ s.title }} <span class="muted small">{{ 'sheet.type.' + s.type | transloco }}</span>
                </button>
              </li>
            }
          </ul>
        }
      </div>
      @for (entry of panel.entries(); track entry.id) {
        <wyon-sheet-card
          [entry]="entry"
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
    if (dragged === null || dragged === id) {
      return;
    }
    event.preventDefault();
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    this.hint.set({ id, edge: (event.clientY - rect.top) / rect.height < 0.5 ? 'before' : 'after' });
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
