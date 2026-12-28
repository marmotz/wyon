import { Component, ElementRef, Injector, afterNextRender, computed, inject, input, output, signal, type OnChanges } from '@angular/core';
import { Button } from './button';

export interface TabItem {
  id: string;
  label: string;
  testId?: string;
  /** Accessible name of the close button; a tab without it cannot be closed. */
  closeLabel?: string;
}

/** `document` is the bar of open documents, `views` a row of buttons switching the view of a page. */
export type TabsVariant = 'document' | 'views';

/** Own drag data type: a tab dropped on a text editor must not be inserted as text. */
const TAB_DRAG_TYPE = 'application/x-wyon-tab';

/**
 * A tab list. Left, right, Home and End move between the tabs and select them; only the selected tab is in the
 * tab order. Projected content follows the tabs (a "new" button for instance). The tabs of a `reorderable`
 * document bar can be dragged to another place, which `moved` reports.
 */
@Component({
  selector: 'wyon-tabs',
  imports: [Button],
  host: {
    role: 'tablist',
    '[attr.aria-label]': 'label()',
    '[attr.data-variant]': 'variant()',
    '(keydown)': 'onKeydown($event)',
  },
  template: `
    @for (item of items(); track item.id) {
      @if (variant() === 'document') {
        <span
          class="tab"
          [class.active]="item.id === active()"
          [class.drop-before]="hint()?.id === item.id && hint()?.edge === 'before'"
          [class.drop-after]="hint()?.id === item.id && hint()?.edge === 'after'"
          [attr.draggable]="reorderable() ? 'true' : null"
          (dragstart)="onDragStart($event, item.id)"
          (dragover)="onDragOver($event, item.id)"
          (dragleave)="onDragLeave($event, item.id)"
          (drop)="onDrop($event, item.id)"
          (dragend)="onDragEnd()"
        >
          <button
            type="button"
            role="tab"
            wyon-button
            variant="ghost"
            class="tab-label"
            [attr.aria-selected]="item.id === active()"
            [attr.tabindex]="item.id === current() ? 0 : -1"
            [attr.data-testid]="item.testId"
            (click)="picked.emit(item.id)"
          >{{ item.label }}</button>
          @if (item.closeLabel) {
            <button type="button" wyon-button variant="ghost" class="tab-close" [attr.aria-label]="item.closeLabel" (click)="closed.emit(item.id)" data-testid="tab-close">&times;</button>
          }
        </span>
      } @else {
        <button
          type="button"
          role="tab"
          wyon-button
          [attr.aria-selected]="item.id === active()"
          [attr.tabindex]="item.id === current() ? 0 : -1"
          [attr.data-testid]="item.testId"
          (click)="picked.emit(item.id)"
        >{{ item.label }}</button>
      }
    }
    <ng-content />
  `,
  styles: `
    :host([data-variant='views']) { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
    /* Same colours as the document tabs: the current one on the page colour, the hovered one tinted. */
    :host([data-variant='views']) [wyon-button][aria-selected='true'] { background: var(--surface); }
    :host([data-variant='views']) [wyon-button][aria-selected='false'] { background: var(--surface-2); color: var(--muted); }
    :host([data-variant='views']) [wyon-button][aria-selected='false']:hover { background: var(--accent-soft); color: var(--text); }
    :host([data-variant='document']) {
      display: flex; flex: none; align-items: flex-end; gap: 0.3rem; padding: 0.35rem 0.75rem 0; border-bottom: 1px solid var(--ed-border, var(--border));
      background: var(--side); overflow-x: auto; scrollbar-width: thin;
    }
    .tab {
      display: inline-flex; flex: none; align-items: center; padding: 0.15rem 0.2rem; border: 1px solid var(--ed-border, var(--border)); border-bottom: none;
      border-radius: var(--radius) var(--radius) 0 0; background: var(--surface-2); color: var(--muted);
    }
    .tab { position: relative; }
    .tab.drop-before::before, .tab.drop-after::after { content: ''; position: absolute; top: 0; bottom: 0; width: 3px; background: var(--accent); pointer-events: none; }
    .tab.drop-before::before { left: -0.25rem; }
    .tab.drop-after::after { right: -0.25rem; }
    .tab.active { background: var(--ed-bg, var(--surface)); border-color: transparent; color: var(--accent); }
    /* The bar marks the current tab: the buttons inside keep a flat look, selected or not. */
    :host([data-variant='document']) .tab [wyon-button] { background: none; border-color: transparent; color: inherit; }
    :host([data-variant='document']) .tab:not(.active):hover { background: var(--accent-soft); color: var(--text); }
    :host([data-variant='document']) ::ng-deep > [wyon-button] { flex: none; align-self: center; margin: 0 0 0.35rem auto; white-space: nowrap; }
    .tab-label { display: block; max-width: 14rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding: 0.3rem 0.5rem; }
    :host([data-variant='document']) .tab .tab-close { padding: 0.1rem 0.4rem; color: var(--muted); line-height: 1.2; }
    :host([data-variant='document']) .tab .tab-close:hover { background: var(--surface-2); color: var(--accent); }
  `,
})
export class Tabs implements OnChanges {
  readonly items = input.required<readonly TabItem[]>();
  readonly active = input<string | null>(null);
  readonly label = input.required<string>();
  readonly variant = input<TabsVariant>('views');
  /** Lets the tabs be dragged to another place; `document` variant only. */
  readonly reorderable = input(false);
  readonly picked = output<string>();
  readonly closed = output<string>();
  /** A dragged tab was dropped: `index` is its final position. */
  readonly moved = output<{ id: string; index: number }>();

  /** Where the dragged tab would land. */
  protected readonly hint = signal<{ id: string; edge: 'before' | 'after' } | null>(null);
  private dragged: string | null = null;

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  /** The tab that holds the place of the list in the tab order. */
  protected readonly current = computed(() => {
    const items = this.items();
    return (items.find((item) => item.id === this.active()) ?? items[0])?.id;
  });

  /** Reordering the items moves their DOM nodes, which drops the focus: give it back after the render. */
  ngOnChanges(): void {
    const focused = document.activeElement;
    if (!(focused instanceof HTMLElement) || !this.host.nativeElement.contains(focused)) return;
    afterNextRender(
      () => {
        if (focused.isConnected && document.activeElement === document.body) focused.focus();
      },
      { injector: this.injector },
    );
  }

  protected onDragStart(event: DragEvent, id: string): void {
    if (!this.reorderable() || !event.dataTransfer) return;
    this.dragged = id;
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData(TAB_DRAG_TYPE, id);
  }

  protected onDragOver(event: DragEvent, id: string): void {
    if (!this.accepts(event)) return;
    if (id === this.dragged) {
      this.hint.set(null);
      return;
    }
    event.preventDefault();
    this.hint.set({ id, edge: edgeOf(event) });
  }

  protected onDragLeave(event: DragEvent, id: string): void {
    // moving between the children of a tab also leaves it
    if ((event.currentTarget as HTMLElement).contains(event.relatedTarget as Node | null)) return;
    if (this.hint()?.id === id) this.hint.set(null);
  }

  protected onDrop(event: DragEvent, id: string): void {
    if (!this.accepts(event)) return;
    event.preventDefault();
    const dragged = event.dataTransfer!.getData(TAB_DRAG_TYPE);
    this.onDragEnd();
    const ids = this.items().map((item) => item.id);
    if (dragged === id || !ids.includes(dragged)) return;
    // the final position is counted without the dragged tab
    const index = ids.filter((other) => other !== dragged).indexOf(id) + (edgeOf(event) === 'after' ? 1 : 0);
    this.moved.emit({ id: dragged, index });
  }

  protected onDragEnd(): void {
    this.dragged = null;
    this.hint.set(null);
  }

  private accepts(event: DragEvent): boolean {
    return this.reorderable() && !!event.dataTransfer?.types.includes(TAB_DRAG_TYPE);
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const tabs = [...this.host.nativeElement.querySelectorAll<HTMLElement>('[role="tab"]')];
    const from = tabs.indexOf(event.target as HTMLElement);
    if (from < 0) return;
    const to = { ArrowLeft: from - 1, ArrowRight: from + 1, Home: 0, End: tabs.length - 1 }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    const index = (to + tabs.length) % tabs.length;
    tabs[index]!.focus();
    this.picked.emit(this.items()[index]!.id);
  }
}

/** The half of the hovered tab the pointer is over. */
function edgeOf(event: DragEvent): 'before' | 'after' {
  const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
  return (event.clientX - rect.left) / rect.width < 0.5 ? 'before' : 'after';
}
