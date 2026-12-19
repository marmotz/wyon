import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ArcLegend } from './arc-legend';
import { arcLanes } from './arc-lanes';
import { chronologyGaps, columnOf } from './chronology';
import { StructureStore } from './structure-store';
import { LanguageService } from '../core/i18n/i18n';
import { formatDate } from '../shared/ui/date-format';
import { Chip } from '../shared/ui/chip';
import { Callout } from '../shared/ui/callout';
import { List } from '../shared/ui/list';
import { Empty } from '../shared/ui/empty';
import { Card } from '../shared/ui/card';
import { Icon } from '../shared/ui/icon';

/**
 * Chronological strip ("frise chronologique", T17): the columns computed by the core from relations and dates.
 * Dropping an entry in a gap puts it between the neighbouring columns (written in both entities, D49); dropping it
 * on another entry makes the two simultaneous. Time runs from top to bottom: each moment is a row, its simultaneous entries
 * side by side. Alt+Up and Alt+Down move the selected entry one moment.
 */
@Component({
  selector: 'wyon-chronology-strip',
  imports: [ArcLegend, Card, Icon, Empty, List, Callout, Chip, TranslocoPipe],
  template: `
    @if (!columns().length && undated().length) {
      <div wyon-card variant="plain" class="plan-card chrono-undated" data-testid="chrono-undated">
        <svg wyon-icon name="calendar"></svg>
        <h2>{{ 'structure.chrono.undated-title' | transloco }}</h2>
        <p wyon-empty>{{ 'structure.chrono.undated' | transloco }}</p>
      </div>
    } @else if (columns().length) {
      <div wyon-card variant="plain" class="plan-card" data-testid="chronology">
        @if (lanes().length) {
          <wyon-arc-legend [lanes]="lanes()" />
        }
        <div class="chrono" [style.grid-template-columns]="'minmax(0, 1fr)' + ' 2rem'.repeat(lanes().length)">
          @for (gap of gaps(); track $index; let i = $index) {
            <div
              class="gap"
              (dragover)="onOver($event)"
              (drop)="onGapDrop($event, gap.previous, gap.next)"
              [attr.aria-label]="'structure.chrono.gap' | transloco"
              data-testid="chrono-gap"
            ></div>
            @for (arc of lanes(); track arc.name) {
              <div class="lane-cell lane-gap" [class.through]="arc.links[i]" [class.thin]="arc.cells[i - 1] === 'through' || arc.cells[i] === 'through'" [class.dim]="faded(arc.name)" [style.--arc]="arc.color"></div>
            }
            @if (columns()[i]; as column) {
              <div class="chrono-column" role="group" [attr.aria-label]="'structure.chrono.column' | transloco: { n: i + 1 }" data-testid="chrono-column">
                <small class="moment">{{ i + 1 }}</small>
                <div class="chrono-items">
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
                    <!-- a shared moment: the line alone would not say which entry the arc goes through -->
                    @if (column.length > 1) {
                      @for (arc of lanes(); track arc.name) {
                        @if (arc.textIds.includes(item.id)) {
                          <span class="arc-dot" [style.background]="arc.color" [attr.title]="arc.name" data-testid="item-arc">{{ arc.letter }}</span>
                        }
                      }
                    }
                    <strong>{{ item.title || ('structure.untitled' | transloco) }}</strong>
                    @if (item.kind === 'sheet') {
                      <span wyon-chip>{{ 'structure.chrono.event' | transloco }}</span>
                    }
                    @if (item.date) {
                      <small class="muted">{{ formatDate(item.date) }}</small>
                    }
                  </div>
                }
                </div>
              </div>
              @for (arc of lanes(); track arc.name) {
                <div
                  class="lane-cell"
                  [class.on]="arc.cells[i] === 'on'"
                  [class.through]="arc.cells[i] === 'through'"
                  [class.dim]="faded(arc.name)"
                  [style.--arc]="arc.color"
                  [attr.data-cell]="arc.cells[i]"
                  [attr.title]="arc.name"
                  data-testid="lane-cell"
                ></div>
              }
            }
          }
        </div>
      </div>
    }
    @if (!columns().length && !undated().length) {
      <p wyon-empty data-testid="chrono-empty">{{ 'structure.chrono.empty' | transloco }}</p>
    }
    @if (undated().length) {
      <h2 class="unplaced-title" data-testid="undated-title">{{ 'structure.chrono.loose' | transloco }}</h2>
      <p class="muted small">{{ 'structure.chrono.loose-hint' | transloco }}</p>
      <div
        wyon-card
        variant="plain"
        class="plan-card unplaced-drop"
        [class.over]="overUndated()"
        (dragover)="onUndatedOver($event)"
        (dragleave)="overUndated.set(false)"
        (drop)="onUndatedDrop($event)"
        data-testid="undated-drop"
      >
        <ul wyon-list>
          @for (item of undated(); track item.id) {
            <li
              class="tree-row loose-row"
              [class.selected]="item.id === store.selectedId()"
              tabindex="0"
              draggable="true"
              (click)="store.select(item.id)"
              (dblclick)="open(item.id, item.kind)"
              (keydown.enter)="open(item.id, item.kind)"
              (dragstart)="store.dragId.set(item.id)"
              (dragend)="store.dragId.set(null)"
              data-testid="undated-row"
            >
              <svg wyon-icon name="document" class="node-icon"></svg>
              <span class="title grow">{{ item.title || ('structure.untitled' | transloco) }}</span>
              @if (item.kind === 'sheet') {
                <span wyon-chip>{{ 'structure.chrono.event' | transloco }}</span>
              }
            </li>
          }
        </ul>
      </div>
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
  private readonly language = inject(LanguageService);

  protected formatDate(date: string): string {
    return formatDate(date, this.language.active());
  }

  protected readonly columns = computed(() => this.store.timeline()?.columns ?? []);
  /** What neither a date nor a relation places in time: listed apart, under the strip. */
  protected readonly undated = computed(() => this.store.timeline()?.undated ?? []);
  protected readonly overUndated = signal(false);
  protected readonly lanes = computed(() => arcLanes(this.columns().map((c) => c.map((i) => i.id)), this.store.arcs()));

  protected faded(arc: string): boolean {
    return this.store.focusedArc() !== null && this.store.focusedArc() !== arc;
  }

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

  protected onUndatedOver(event: DragEvent): void {
    if (this.store.dragId() === null) return;
    event.preventDefault();
    this.overUndated.set(true);
  }

  /** Taken out of time: its relations are cleared. A dated entry stays where its date puts it. */
  protected async onUndatedDrop(event: DragEvent): Promise<void> {
    event.preventDefault();
    const dragged = this.store.dragId();
    this.store.dragId.set(null);
    this.overUndated.set(false);
    if (dragged !== null && !this.undated().some((item) => item.id === dragged)) await this.store.clearOrderRelations(dragged);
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
    if (event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
      event.preventDefault();
      void this.store.stepChronology(id, event.key === 'ArrowUp' ? -1 : 1);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      this.open(id, kind);
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      const target = ids[columnOf(ids, id) + (event.key === 'ArrowUp' ? -1 : 1)]?.[0];
      if (target) {
        this.store.select(target);
        // read now: `currentTarget` is cleared once the event has been dispatched
        const strip = (event.currentTarget as HTMLElement).closest('.chrono');
        queueMicrotask(() => strip?.querySelector<HTMLElement>(`[data-id="${target}"]`)?.focus());
      }
    }
  }
}
