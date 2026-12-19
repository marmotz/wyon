import { Component, computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { chronologyGaps, columnOf } from './chronology';
import { StructureStore } from './structure-store';
import { Chip } from '../shared/ui/chip';
import { Callout } from '../shared/ui/callout';
import { List } from '../shared/ui/list';
import { Empty } from '../shared/ui/empty';

/**
 * Chronological strip ("frise chronologique", T17): the columns computed by the core from relations and dates.
 * Dropping an entry in a gap puts it between the neighbouring columns (written in both entities, D49); dropping it
 * on another entry makes the two simultaneous. Alt+Left and Alt+Right move the selected entry one column.
 */
@Component({
  selector: 'wyon-chronology-strip',
  imports: [Empty, List, Callout, Chip, TranslocoPipe],
  template: `
    <div class="strip-scroll" data-testid="chronology">
      <div class="chrono">
        @for (gap of gaps(); track $index; let i = $index) {
          <div
            class="gap"
            (dragover)="onOver($event)"
            (drop)="onGapDrop($event, gap.previous, gap.next)"
            [attr.aria-label]="'structure.chrono.gap' | transloco"
            data-testid="chrono-gap"
          ></div>
          @if (columns()[i]; as column) {
            <div class="chrono-column" role="group" [attr.aria-label]="'structure.chrono.column' | transloco: { n: i + 1 }" data-testid="chrono-column">
              <small class="muted">{{ i + 1 }}</small>
              @for (item of column; track item.id) {
                <div
                  class="chrono-item"
                  [class.selected]="item.id === store.selectedId()"
                  [class.sheet]="item.kind === 'sheet'"
                  tabindex="0"
                  draggable="true"
                  [attr.data-id]="item.id"
                  (click)="store.select(item.id)"
                  (dblclick)="open(item.id, item.kind)"
                  (keydown)="onKey($event, item.id, item.kind)"
                  (dragstart)="store.dragId.set(item.id)"
                  (dragover)="onOver($event)"
                  (drop)="onItemDrop($event, item.id)"
                  (dragend)="store.dragId.set(null)"
                  data-testid="chrono-item"
                >
                  <strong>{{ item.title || ('structure.untitled' | transloco) }}</strong>
                  @if (item.kind === 'sheet') {
                    <span wyon-chip>{{ 'structure.chrono.event' | transloco }}</span>
                  }
                  @if (item.date) {
                    <small class="muted">{{ item.date }}</small>
                  }
                </div>
              }
            </div>
          }
        }
      </div>
    </div>
    @if (!columns().length) {
      <p wyon-empty data-testid="chrono-empty">{{ 'structure.chrono.empty' | transloco }}</p>
    }
    @if (issues().length) {
      <h2>{{ 'structure.chrono.issues' | transloco }}</h2>
      <ul wyon-list data-testid="chrono-issues">
        @for (issue of issues(); track $index) {
          <li wyon-callout variant="warn" data-testid="chrono-issue">
            <strong>{{ 'timeline.issue.' + issue.kind | transloco }}</strong>
            <span>{{ issue.titles }}</span>
          </li>
        }
      </ul>
    }
  `,
})
export class ChronologyStrip {
  protected readonly store = inject(StructureStore);
  private readonly router = inject(Router);

  protected readonly columns = computed(() => this.store.timeline()?.columns ?? []);
  protected readonly gaps = computed(() => chronologyGaps(this.columns().map((c) => c.map((i) => i.id))));
  protected readonly issues = computed(() => {
    const titles = new Map(this.columns().flatMap((c) => c.map((i) => [i.id, i.title || i.id] as const)));
    return (this.store.timeline()?.issues ?? []).map((issue) => ({ kind: issue.kind, titles: issue.ids.map((id) => titles.get(id) ?? id).join(', ') }));
  });

  protected onOver(event: DragEvent): void {
    if (this.store.dragId() !== null) event.preventDefault();
  }

  protected async onGapDrop(event: DragEvent, previous: string | null, next: string | null): Promise<void> {
    event.preventDefault();
    const dragged = this.store.dragId();
    this.store.dragId.set(null);
    // Dropping next to itself changes nothing.
    if (dragged !== null && dragged !== previous && dragged !== next) await this.store.placeInChronology(dragged, previous, next);
  }

  protected async onItemDrop(event: DragEvent, targetId: string): Promise<void> {
    event.preventDefault();
    event.stopPropagation();
    const dragged = this.store.dragId();
    this.store.dragId.set(null);
    if (dragged !== null && dragged !== targetId) await this.store.setOrderRelation(dragged, 'same-time', targetId);
  }

  protected open(id: string, kind: 'text' | 'sheet'): void {
    void this.router.navigate(kind === 'text' ? ['/writing', id] : ['/bible/sheets', id]);
  }

  protected onKey(event: KeyboardEvent, id: string, kind: 'text' | 'sheet'): void {
    const ids = this.columns().map((c) => c.map((i) => i.id));
    if (event.altKey && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
      event.preventDefault();
      void this.store.stepChronology(id, event.key === 'ArrowLeft' ? -1 : 1);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      this.open(id, kind);
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      const target = ids[columnOf(ids, id) + (event.key === 'ArrowLeft' ? -1 : 1)]?.[0];
      if (target) {
        this.store.select(target);
        queueMicrotask(() => (event.currentTarget as HTMLElement).closest('.chrono')?.querySelector<HTMLElement>(`[data-id="${target}"]`)?.focus());
      }
    }
  }
}
