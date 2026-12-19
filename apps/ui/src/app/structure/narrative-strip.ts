import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { arcSpan } from '@wyon/core';
import { arcColor, arcLetter } from './arc-colors';
import { sectionPaths } from './plan-tree';
import { StructureStore } from './structure-store';
import { Button } from '../shared/ui/button';
import { Chip } from '../shared/ui/chip';
import { Empty } from '../shared/ui/empty';

/** One cell of an arc line: the arc is in this text, runs through it, or is not there. */
export type ArcCell = 'on' | 'through' | 'off';

/**
 * Narrative strip ("frise narrative", T18): the texts in reading order, one block each, reordered by drag and drop
 * (or Alt+Left and Alt+Right), with one line per narrative arc running through the texts it crosses (structure.md).
 */
@Component({
  selector: 'wyon-narrative-strip',
  imports: [Empty, Chip, Button, TranslocoPipe],
  template: `
    <div class="strip-scroll" data-testid="narrative">
      <div class="strip" [style.grid-template-columns]="'9rem repeat(' + blocks().length + ', 9rem)'">
        <div class="strip-head"></div>
        @for (block of blocks(); track block.id) {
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
            @if (block.path) {
              <small class="muted">{{ block.path }}</small>
            }
            <strong>{{ block.title || ('structure.untitled' | transloco) }}</strong>
            @if (block.status) {
              <span wyon-chip>{{ block.status }}</span>
            }
          </div>
        }
        @for (arc of lanes(); track arc.name) {
          <button
            type="button"
            wyon-button variant="ghost" left class="lane-name"
            [attr.aria-pressed]="store.focusedArc() === arc.name"
            (click)="store.focusedArc.set(store.focusedArc() === arc.name ? null : arc.name)"
            data-testid="lane-name"
          >
            <span class="arc-dot" [style.background]="arc.color">{{ arc.letter }}</span> {{ arc.name }}
          </button>
          @for (cell of arc.cells; track $index) {
            <div
              class="lane-cell"
              [class.on]="cell === 'on'"
              [class.through]="cell === 'through'"
              [class.dim]="store.focusedArc() !== null && store.focusedArc() !== arc.name"
              [style.--arc]="arc.color"
              [attr.data-cell]="cell"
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
    this.hint.set({ id, edge: (event.clientX - rect.left) / rect.width < 0.5 ? 'before' : 'after' });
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
    if (event.altKey && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
      event.preventDefault();
      void this.store.step(id, event.key === 'ArrowLeft' ? 'up' : 'down');
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      const order = this.store.narrativeIds();
      const at = order.indexOf(id) + (event.key === 'ArrowLeft' ? -1 : 1);
      const next = order[at];
      if (next) {
        this.store.select(next);
        queueMicrotask(() => (event.currentTarget as HTMLElement).parentElement?.querySelector<HTMLElement>(`[data-id="${next}"]`)?.focus());
      }
    } else if (event.key === 'Enter') {
      event.preventDefault();
      this.open(id);
    }
  }
}
