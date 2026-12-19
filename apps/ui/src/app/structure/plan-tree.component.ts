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
  imports: [Empty, List, StatusChip, Chip, Button, TranslocoPipe],
  template: `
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
          [attr.aria-level]="row.depth + 1"
          [attr.aria-selected]="row.node.id === store.selectedId()"
          [attr.aria-expanded]="row.node.kind === 'section' ? !store.collapsed().has(row.node.id) : null"
          [attr.data-id]="row.node.id"
          [style.padding-left.rem]="row.depth * 1.4"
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
              {{ store.collapsed().has(row.node.id) ? '▸' : '▾' }}
            </button>
          } @else {
            <span class="fold-space" aria-hidden="true"></span>
          }
          <span class="grow title" [class.missing]="isMissing(row.node)">{{ row.node.title || ('structure.untitled' | transloco) }}</span>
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
        <li wyon-empty data-testid="tree-empty">{{ 'structure.empty' | transloco }}</li>
      }
    </ul>

    @if (store.plan()?.unplaced?.length) {
      <h2>{{ 'structure.unplaced' | transloco }}</h2>
      <p class="muted small">{{ 'structure.unplaced-hint' | transloco }}</p>
      <ul wyon-list variant="lines" data-testid="unplaced">
        @for (text of store.plan()!.unplaced; track text.id) {
          <li
            class="row"
            [class.selected]="text.id === store.selectedId()"
            draggable="true"
            (dragstart)="store.dragId.set(text.id)"
            (dragend)="onDragEnd()"
            data-testid="unplaced-row"
          >
            <button type="button" wyon-button variant="link" left class="grow" (click)="store.select(text.id)">{{ text.title || ('structure.untitled' | transloco) }}</button>
            <button type="button" wyon-button variant="ghost" (click)="store.move(text.id, { parentId: null })" data-testid="unplaced-place">{{ 'structure.place' | transloco }}</button>
          </li>
        }
      </ul>
    }
    <div class="tree-root-drop" (dragover)="onRootOver($event)" (drop)="onRootDrop($event)" data-testid="tree-root-drop">
      <span class="muted small">{{ 'structure.drop-root' | transloco }}</span>
    </div>
  `,
})
export class PlanTree {
  protected readonly store = inject(StructureStore);
  protected readonly statusStore = inject(StatusStore);
  private readonly router = inject(Router);
  private readonly tree = viewChild<unknown, ElementRef<HTMLElement>>('tree', { read: ElementRef });

  protected readonly hint = signal<{ id: string; edge: DropEdge } | null>(null);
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
    if (dragged === null || dragged === row.node.id) return;
    const edge = this.edgeOf(event, row);
    const allowed = edge === 'inside' ? this.store.canDropInto(dragged, row.node.id) : this.store.canDropInto(dragged, row.parentId);
    if (!allowed) {
      this.hint.set(null);
      return;
    }
    event.preventDefault();
    this.hint.set({ id: row.node.id, edge });
  }

  protected async onDrop(event: DragEvent, row: Located): Promise<void> {
    event.preventDefault();
    const dragged = this.store.dragId();
    const edge = this.edgeOf(event, row);
    this.onDragEnd();
    if (dragged !== null) await this.store.drop(dragged, row.node.id, edge);
  }

  protected onDragEnd(): void {
    this.store.dragId.set(null);
    this.hint.set(null);
  }

  protected onRootOver(event: DragEvent): void {
    if (this.store.dragId() !== null) event.preventDefault();
  }

  protected async onRootDrop(event: DragEvent): Promise<void> {
    event.preventDefault();
    const dragged = this.store.dragId();
    this.onDragEnd();
    if (dragged !== null) await this.store.move(dragged, { parentId: null });
  }

  private edgeOf(event: DragEvent, row: Located): DropEdge {
    const el = (event.currentTarget as HTMLElement).getBoundingClientRect();
    return edgeAt((event.clientY - el.top) / el.height, row.node.kind === 'section');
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
