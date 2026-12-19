import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { arcSpan } from '@wyon/core';
import { arcColor, arcLetter } from './arc-colors';
import { sectionPaths } from './plan-tree';
import { StructureStore } from './structure-store';
import { Button } from '../shared/ui/button';
import { StatusStore } from '../core/project/status-store';
import { StatusChip } from '../shared/ui/status-chip';
import { Empty } from '../shared/ui/empty';
import { Card } from '../shared/ui/card';

/** One cell of an arc line: the arc is in this text, runs through it, or is not there. */
export type ArcCell = 'on' | 'through' | 'off';

/**
 * Narrative strip ("frise narrative", T18): the texts in reading order, one block each, reordered by drag and drop
 * (or Alt+Up and Alt+Down), from top to bottom, with one line per narrative arc running down through the texts it
 * crosses (structure.md).
 */
@Component({
  selector: 'wyon-narrative-strip',
  imports: [Card, Empty, StatusChip, Button, TranslocoPipe],
  template: `
    <div wyon-card variant="plain" class="plan-card" data-testid="narrative">
      @if (lanes().length) {
        <div class="lane-legend">
          @for (arc of lanes(); track arc.name) {
            <button
              type="button"
              wyon-button variant="ghost" size="sm"
              [attr.aria-pressed]="store.focusedArc() === arc.name"
              (click)="store.focusedArc.set(store.focusedArc() === arc.name ? null : arc.name)"
              data-testid="lane-name"
            >
              <span class="arc-dot" [style.background]="arc.color">{{ arc.letter }}</span> {{ arc.name }}
            </button>
          }
        </div>
      }
      <div class="strip" [style.grid-template-columns]="'minmax(0, 1fr)' + ' 2rem'.repeat(lanes().length)">
        @for (block of blocks(); track block.id; let i = $index) {
          <div
            class="block"
            [class.selected]="block.id === store.selectedId()"
            [class.drop-before]="hint()?.id === block.id && hint()?.edge === 'before'"
            [class.drop-after]="hint()?.id === block.id && hint()?.edge === 'after'"
            tabindex="0"
            draggable="true"
            [attr.data-id]="block.id"
            (click)="store.select(block.id)"
            (dblclick)="open(block.id)"
            (keydown)="onKey($event, block.id)"
            (dragstart)="store.dragId.set(block.id)"
            (dragover)="onDragOver($event, block.id)"
            (dragleave)="hint.set(null)"
            (drop)="onDrop($event, block.id)"
            (dragend)="onDragEnd()"
            data-testid="block"
          >
            <span class="order">{{ i + 1 }}</span>
            <strong>{{ block.title || ('structure.untitled' | transloco) }}</strong>
            @if (block.path) {
              <small class="muted">{{ block.path }}</small>
            }
            @if (block.status) {
              <span wyon-status-chip [color]="statusStore.color(block.status)">{{ statusStore.label(block.status) }}</span>
            }
          </div>
          @for (arc of lanes(); track arc.name) {
            <div
              class="lane-cell"
              [class.on]="arc.cells[i] === 'on'"
              [class.through]="arc.cells[i] === 'through'"
              [class.dim]="store.focusedArc() !== null && store.focusedArc() !== arc.name"
              [style.--arc]="arc.color"
              [attr.data-cell]="arc.cells[i]"
              [attr.title]="arc.name"
              data-testid="lane-cell"
            ></div>
          }
        }
      </div>
    </div>
    @if (!blocks().length) {
      <p wyon-empty data-testid="narrative-empty">{{ 'structure.empty' | transloco }}</p>
    }
  `,
})
export class NarrativeStrip {
  protected readonly store = inject(StructureStore);
  protected readonly statusStore = inject(StatusStore);
  private readonly router = inject(Router);
  protected readonly hint = signal<{ id: string; edge: 'before' | 'after' } | null>(null);

  protected readonly blocks = computed(() => {
    const paths = sectionPaths(this.store.items());
    return this.store.narrativeIds().map((id) => {
      const text = this.store.details()[id];
      return { id, title: text?.title ?? '', status: text?.status, path: (paths.get(id) ?? []).join(' / ') };
    });
  });

  protected readonly lanes = computed(() => {
    const order = this.store.narrativeIds();
    return this.store.arcs().map((arc, index) => {
      const span = arcSpan(order, arc);
      const cells: ArcCell[] = order.map((id, i) => (arc.textIds.includes(id) ? 'on' : span && i > span.first && i < span.last ? 'through' : 'off'));
      return { name: arc.name, color: arcColor(index), letter: arcLetter(index), cells };
    });
  });

  protected open(id: string): void {
    void this.router.navigate(['/writing', id]);
  }

  protected onDragOver(event: DragEvent, id: string): void {
    const dragged = this.store.dragId();
    if (dragged === null || dragged === id) return;
    event.preventDefault();
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    this.hint.set({ id, edge: (event.clientY - rect.top) / rect.height < 0.5 ? 'before' : 'after' });
  }

  protected async onDrop(event: DragEvent, id: string): Promise<void> {
    event.preventDefault();
    const dragged = this.store.dragId();
    const edge = this.hint()?.id === id ? this.hint()!.edge : 'after';
    this.onDragEnd();
    if (dragged !== null) await this.store.drop(dragged, id, edge);
  }

  protected onDragEnd(): void {
    this.store.dragId.set(null);
    this.hint.set(null);
  }

  protected onKey(event: KeyboardEvent, id: string): void {
    const up = event.key === 'ArrowUp';
    if (up || event.key === 'ArrowDown') {
      event.preventDefault();
      if (event.altKey) {
        void this.store.step(id, up ? 'up' : 'down');
        return;
      }
      const order = this.store.narrativeIds();
      const next = order[order.indexOf(id) + (up ? -1 : 1)];
      if (next) {
        this.store.select(next);
        // read now: `currentTarget` is cleared once the event has been dispatched
        const strip = (event.currentTarget as HTMLElement).parentElement;
        queueMicrotask(() => strip?.querySelector<HTMLElement>(`[data-id="${next}"]`)?.focus());
      }
    } else if (event.key === 'Enter') {
      event.preventDefault();
      this.open(id);
    }
  }
}
