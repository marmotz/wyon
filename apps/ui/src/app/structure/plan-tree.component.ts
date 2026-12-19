import { Component, ElementRef, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import type { PlanViewNode } from '@wyon/core';
import { arcColor, arcLetter } from './arc-colors';
import type { DropEdge, Located, MoveStep } from './plan-tree';
import { StatusStore } from '../core/project/status-store';
import { StructureStore } from './structure-store';
import { Button } from '../shared/ui/button';
import { Chip } from '../shared/ui/chip';
import { StatusChip } from '../shared/ui/status-chip';
import { List } from '../shared/ui/list';
import { Empty } from '../shared/ui/empty';
import { Card } from '../shared/ui/card';
import { Icon } from '../shared/ui/icon';

/** Edge of a row a pointer is over: the top quarter is before, the bottom quarter after, the middle inside a section. */
export function edgeAt(ratio: number, isSection: boolean): DropEdge {
  if (Number.isNaN(ratio)) return 'after';
  if (isSection) return ratio < 0.25 ? 'before' : ratio > 0.75 ? 'after' : 'inside';
  return ratio < 0.5 ? 'before' : 'after';
}

/**
 * The plan as a tree (structure.md). Reordering: drag and drop with the mouse, or from the keyboard with
 * Alt+arrows (up, down, indent, outdent); arrows move the selection, Left and Right fold and unfold sections.
 */
@Component({
  selector: 'wyon-plan-tree',
  imports: [Card, Icon, Empty, List, StatusChip, Chip, Button, TranslocoPipe],
  template: `
    <div wyon-card variant="plain" class="plan-card">
    <ul wyon-list variant="tree" role="tree" #tree [attr.aria-label]="'structure.tree' | transloco" (keydown)="onKey($event)" data-testid="tree">
      @for (row of store.rows(); track row.node.id) {
        <li
          role="treeitem"
          class="tree-row"
          [class.selected]="row.node.id === store.selectedId()"
          [class.section]="row.node.kind === 'section'"
          [class.dragging]="row.node.id === store.dragId()"
          [class.drop-before]="hint()?.id === row.node.id && hint()?.edge === 'before'"
          [class.drop-after]="hint()?.id === row.node.id && hint()?.edge === 'after'"
          [class.drop-inside]="hint()?.id === row.node.id && hint()?.edge === 'inside'"
          [class.drop-parent]="hint()?.parentId === row.node.id"
          [attr.aria-level]="row.depth + 1"
          [attr.aria-selected]="row.node.id === store.selectedId()"
          [attr.aria-expanded]="row.node.kind === 'section' ? !store.collapsed().has(row.node.id) : null"
          [attr.data-id]="row.node.id"
          [style.padding-left.rem]="0.5 + row.depth * 1.4"
          [style.--indent.rem]="0.5 + row.depth * 1.4"
          [tabindex]="row.node.id === focusId() ? 0 : -1"
          draggable="true"
          (click)="store.select(row.node.id)"
          (dblclick)="open(row.node)"
          (dragstart)="onDragStart($event, row)"
          (dragover)="onDragOver($event, row)"
          (dragleave)="hint.set(null)"
          (drop)="onDrop($event, row)"
          (dragend)="onDragEnd()"
          data-testid="tree-row"
        >
          @if (row.node.kind === 'section') {
            <button type="button" wyon-button variant="ghost" class="fold" tabindex="-1" [attr.aria-label]="'structure.fold' | transloco" (click)="fold($event, row.node.id)" data-testid="fold">
              <svg wyon-icon name="chevron-down" class="chevron" [class.closed]="store.collapsed().has(row.node.id)"></svg>
            </button>
          } @else {
            <span class="fold-space" aria-hidden="true"></span>
          }
          <svg wyon-icon class="node-icon" [name]="row.node.kind === 'section' ? 'folder' : 'document'"></svg>
          <span class="grow title" [class.missing]="isMissing(row.node)">{{ row.node.title || ('structure.untitled' | transloco) }}</span>
          @if (row.node.kind === 'section') {
            <span class="muted small count">{{ row.node.children.length }}</span>
          }
          @if (row.node.label) {
            <span wyon-chip>{{ row.node.label }}</span>
          }
          @if (row.node.kind === 'text' && row.node.status) {
            <span wyon-status-chip [color]="statusStore.color(row.node.status)">{{ statusStore.label(row.node.status) }}</span>
          }
          @if (isMissing(row.node)) {
            <span wyon-chip tone="danger">{{ 'structure.missing' | transloco }}</span>
          }
          @for (arc of arcsOf(row.node); track arc.name) {
            <span class="arc-dot" [style.background]="arc.color" [attr.title]="arc.name" [attr.aria-label]="arc.name" data-testid="arc-dot">{{ arc.letter }}</span>
          }
        </li>
      } @empty {
        <li wyon-empty class="tree-empty" data-testid="tree-empty">{{ 'structure.empty' | transloco }}</li>
      }
    </ul>
    <div class="tree-root-drop" [class.over]="overEnd()" (dragover)="onRootOver($event)" (dragleave)="overEnd.set(false)" (drop)="onRootDrop($event)" data-testid="tree-root-drop">
      <span class="muted small">{{ 'structure.drop-root' | transloco }}</span>
    </div>
    </div>

    @if (store.plan(); as plan) {
      <h2 class="unplaced-title" data-testid="unplaced-title">{{ 'structure.unplaced' | transloco: { count: plan.unplaced.length } }}</h2>
      <p class="muted small">{{ 'structure.unplaced-hint' | transloco }}</p>
      <div
        wyon-card
        variant="plain"
        class="plan-card unplaced-drop"
        [class.over]="overUnplaced()"
        (dragover)="onUnplacedOver($event)"
        (dragleave)="overUnplaced.set(false)"
        (drop)="onUnplacedDrop($event)"
        data-testid="unplaced-drop"
      >
        <ul wyon-list data-testid="unplaced">
          @for (text of plan.unplaced; track text.id) {
            <li
              class="tree-row loose-row"
              [class.selected]="text.id === store.selectedId()"
              tabindex="0"
              draggable="true"
              (click)="store.select(text.id)"
              (keydown.enter)="store.select(text.id)"
              (dragstart)="onUnplacedDragStart($event, text.id)"
              (dragend)="onDragEnd()"
              data-testid="unplaced-row"
            >
              <svg wyon-icon name="document" class="node-icon"></svg>
              <span class="title grow">{{ text.title || ('structure.untitled' | transloco) }}</span>
              <button type="button" wyon-button size="sm" (click)="$event.stopPropagation(); store.move(text.id, { parentId: null })" (keydown.enter)="$event.stopPropagation()" data-testid="unplaced-place">{{ 'structure.place' | transloco }}</button>
            </li>
          } @empty {
            <li wyon-empty class="tree-empty small" data-testid="unplaced-empty">{{ 'structure.unplaced-empty' | transloco }}</li>
          }
        </ul>
      </div>
    }
  `,
})
export class PlanTree {
  protected readonly store = inject(StructureStore);
  protected readonly statusStore = inject(StatusStore);
  private readonly router = inject(Router);
  private readonly tree = viewChild<unknown, ElementRef<HTMLElement>>('tree', { read: ElementRef });

  /** Where the dragged node would land: the marked row and edge, and the section that would receive it. */
  protected readonly hint = signal<{ id: string; edge: DropEdge; parentId: string | null } | null>(null);
  protected readonly overEnd = signal(false);
  protected readonly overUnplaced = signal(false);
  /** The row that takes the Tab stop: the selected one, else the first. */
  protected focusId(): string | null {
    return this.store.selectedId() ?? this.store.rows()[0]?.node.id ?? null;
  }

  private readonly arcIndex = (name: string): number => this.store.arcs().findIndex((a) => a.name === name);

  constructor() {
    // Keep the keyboard focus on the selected row while it moves.
    effect(() => {
      const id = this.store.selectedId();
      untracked(() =>
        queueMicrotask(() => {
          const root = this.tree()?.nativeElement;
          const row = id ? root?.querySelector<HTMLElement>(`[data-id="${id}"]`) : null;
          if (row && root?.contains(root.ownerDocument.activeElement) && root.ownerDocument.activeElement !== row) row.focus();
        }),
      );
    });
  }

  protected isMissing(node: PlanViewNode): boolean {
    return node.kind === 'text' && node.missing === true;
  }

  protected arcsOf(node: PlanViewNode): { name: string; color: string; letter: string }[] {
    if (node.kind !== 'text') return [];
    return this.store.arcsOfText(node.id).map((name) => ({ name, color: arcColor(this.arcIndex(name)), letter: arcLetter(this.arcIndex(name)) }));
  }

  protected fold(event: Event, id: string): void {
    event.stopPropagation();
    this.store.toggleCollapsed(id);
  }

  protected open(node: PlanViewNode): void {
    if (node.kind === 'text') void this.router.navigate(['/writing', node.id]);
    else this.store.toggleCollapsed(node.id);
  }

  // ---------- drag and drop ----------

  protected onDragStart(event: DragEvent, row: Located): void {
    this.store.dragId.set(row.node.id);
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', row.node.id);
    }
  }

  protected onDragOver(event: DragEvent, row: Located): void {
    const dragged = this.store.dragId();
    if (dragged === null) return;
    const { target, edge } = this.dropTarget(event, row);
    const receiving = edge === 'inside' ? target.node.id : target.parentId;
    if (dragged === target.node.id || !this.store.canDropInto(dragged, receiving)) {
      this.hint.set(null);
      return;
    }
    event.preventDefault();
    this.hint.set({ id: target.node.id, edge, parentId: edge === 'inside' ? null : target.parentId });
  }

  protected async onDrop(event: DragEvent, row: Located): Promise<void> {
    event.preventDefault();
    const dragged = this.store.dragId();
    const { target, edge } = this.dropTarget(event, row);
    this.onDragEnd();
    if (dragged !== null) await this.store.drop(dragged, target.node.id, edge);
  }

  protected onDragEnd(): void {
    this.store.dragId.set(null);
    this.hint.set(null);
    this.overEnd.set(false);
    this.overUnplaced.set(false);
  }

  protected onUnplacedDragStart(event: DragEvent, id: string): void {
    this.store.dragId.set(id);
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', id);
    }
  }

  /** Only a text of the plan can be dropped here: that takes it out of the plan. */
  protected onUnplacedOver(event: DragEvent): void {
    const dragged = this.store.dragId();
    if (dragged === null || !this.store.isPlacedText(dragged)) return;
    event.preventDefault();
    this.overUnplaced.set(true);
  }

  protected async onUnplacedDrop(event: DragEvent): Promise<void> {
    event.preventDefault();
    const dragged = this.store.dragId();
    this.onDragEnd();
    if (dragged !== null && this.store.isPlacedText(dragged)) await this.store.detachText(dragged);
  }

  protected onRootOver(event: DragEvent): void {
    if (this.store.dragId() === null) return;
    event.preventDefault();
    this.overEnd.set(true);
  }

  protected async onRootDrop(event: DragEvent): Promise<void> {
    event.preventDefault();
    const dragged = this.store.dragId();
    this.onDragEnd();
    if (dragged !== null) await this.store.move(dragged, { parentId: null });
  }

  /**
   * The row and edge a pointer stands for. Under the header of an open section, what follows on screen is its first
   * child: the drop goes there, not after the whole section.
   */
  private dropTarget(event: DragEvent, row: Located): { target: Located; edge: DropEdge } {
    const el = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const edge = edgeAt((event.clientY - el.top) / el.height, row.node.kind === 'section');
    if (edge === 'after' && row.node.kind === 'section') {
      const rows = this.store.rows();
      const next = rows[rows.findIndex((r) => r.node.id === row.node.id) + 1];
      if (next?.parentId === row.node.id) return { target: next, edge: 'before' };
    }
    return { target: row, edge };
  }

  // ---------- keyboard ----------

  protected onKey(event: KeyboardEvent): void {
    if ((event.target as HTMLElement).closest('input, textarea, select')) return;
    const rows = this.store.rows();
    const id = this.store.selectedId();
    const index = rows.findIndex((r) => r.node.id === id);
    const row = index >= 0 ? rows[index]! : null;

    if (event.altKey && !event.ctrlKey && !event.metaKey) {
      const steps: Record<string, MoveStep> = { ArrowUp: 'up', ArrowDown: 'down', ArrowRight: 'indent', ArrowLeft: 'outdent' };
      const step = steps[event.key];
      if (step && id) {
        event.preventDefault();
        void this.store.step(id, step);
      }
      return;
    }
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        this.store.select(rows[Math.min(rows.length - 1, index + 1)]?.node.id ?? null);
        break;
      case 'ArrowUp':
        event.preventDefault();
        this.store.select(rows[Math.max(0, index - 1)]?.node.id ?? null);
        break;
      case 'ArrowRight':
        if (row?.node.kind === 'section' && this.store.collapsed().has(row.node.id)) {
          event.preventDefault();
          this.store.toggleCollapsed(row.node.id);
        }
        break;
      case 'ArrowLeft':
        if (row?.node.kind === 'section' && !this.store.collapsed().has(row.node.id)) {
          event.preventDefault();
          this.store.toggleCollapsed(row.node.id);
        } else if (row?.parentId) {
          event.preventDefault();
          this.store.select(row.parentId);
        }
        break;
      case 'Enter':
        if (row) {
          event.preventDefault();
          this.open(row.node);
        }
        break;
      case 'Delete':
        if (row) {
          event.preventDefault();
          if (row.node.kind === 'section') void this.store.removeSection(row.node.id);
          else void this.store.detachText(row.node.id);
        }
        break;
    }
  }
}
