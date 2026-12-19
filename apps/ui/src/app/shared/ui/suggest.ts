import { Component, ElementRef, Injector, afterNextRender, computed, effect, inject, input, linkedSignal, signal, viewChild } from '@angular/core';
import { fold, matchSegments } from './match-segments';

let nextId = 0;

/**
 * Suggestion list of a free text field, drawn like the list of a select (never a native `<datalist>`).
 * Wraps the `<input>` of the caller: any text can be typed, and picking a suggestion writes it in the field
 * and fires `input` then `change`, so the caller only listens to its own field.
 * Nothing is highlighted until an arrow key, so Enter keeps its meaning for the typed text.
 */
@Component({
  selector: 'wyon-suggest',
  host: {
    '(focusin)': 'show()',
    '(focusout)': 'open.set(false)',
    '(click)': 'onClick($event)',
    '(input)': 'onInput($event)',
  },
  template: `
    <ng-content />
    @if (visible()) {
      <ul #list popover="manual" class="menu" role="listbox" [id]="listId">
        @for (item of items(); track item; let i = $index) {
          <li
            class="option"
            role="option"
            [id]="listId + '-' + i"
            [class.active]="i === active()"
            [attr.aria-selected]="i === active()"
            [attr.data-value]="item"
            data-testid="suggestion"
            (mousedown)="$event.preventDefault()"
            (click)="choose($event, item)"
          >@for (seg of segments(item); track $index) {@if (seg.match) {<strong data-testid="suggestion-match">{{ seg.text }}</strong>} @else {<span>{{ seg.text }}</span>}}</li>
        }
      </ul>
    }
  `,
  styles: `
    :host { display: contents; }
    .menu {
      position: fixed; inset: auto; margin: 0; z-index: 30; box-sizing: border-box; overflow-y: auto; list-style: none;
      padding: 0.25rem; background: var(--bg); color: var(--text); border: 1px solid var(--border); border-radius: var(--radius); box-shadow: 0 4px 14px rgba(0, 0, 0, 0.12);
      width: max-content; max-width: calc(100vw - 1rem);
    }
    .option { padding: 0.4rem 0.6rem; font-weight: 400; border-radius: calc(var(--radius) - 2px); cursor: pointer; white-space: nowrap; }
    .option + .option { margin-top: 0.1rem; }
    .option:hover, .option.active { background: var(--surface); }
    strong { font-weight: 700; }
  `,
})
export class Suggest {
  readonly suggestions = input.required<readonly string[]>();

  protected readonly listId = `wyon-suggest-${nextId++}`;
  protected readonly open = signal(false);
  /** What was typed since the list opened: the value the field already had does not filter. */
  private readonly query = signal('');
  protected readonly items = computed(() => {
    const query = fold(this.query()).trim();
    return this.suggestions().filter((s) => fold(s).includes(query));
  });
  protected readonly visible = computed(() => this.open() && this.items().length > 0);
  protected readonly active = linkedSignal<readonly string[], number>({ source: this.items, computation: () => -1 });

  protected segments(item: string) {
    return matchSegments(item, this.query());
  }

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly list = viewChild<ElementRef<HTMLUListElement>>('list');
  private picking = false;

  constructor() {
    const injector = inject(Injector);
    // Capture: the list takes the keys it uses before the handlers of the field see them.
    this.host.addEventListener('keydown', (event) => this.onKeydown(event), true);
    effect(() => {
      const field = this.field();
      field?.setAttribute('role', 'combobox');
      field?.setAttribute('autocomplete', 'off');
      field?.setAttribute('aria-expanded', String(this.visible()));
      if (this.visible() && this.active() >= 0) {
        field?.setAttribute('aria-activedescendant', `${this.listId}-${this.active()}`);
      } else {
        field?.removeAttribute('aria-activedescendant');
      }
    });
    effect((onCleanup) => {
      const list = this.list()?.nativeElement;
      this.items();
      if (!list) {
        return;
      }
      afterNextRender(() => this.place(list), { injector });
      const follow = () => this.position(list);
      document.addEventListener('scroll', follow, true);
      window.addEventListener('resize', follow);
      onCleanup(() => {
        document.removeEventListener('scroll', follow, true);
        window.removeEventListener('resize', follow);
      });
    });
  }

  protected show(): void {
    if (!this.open() && !this.picking) {
      this.query.set('');
      this.open.set(true);
    }
  }

  protected onClick(event: Event): void {
    if (event.target === this.field()) {
      this.show();
    }
  }

  protected onInput(event: Event): void {
    if (!this.picking) {
      this.query.set((event.target as HTMLInputElement).value);
      this.open.set(true);
    }
  }

  protected choose(event: Event, item: string): void {
    // Inside a `<label>`, the click would be forwarded to the field and open the list again.
    event.preventDefault();
    event.stopPropagation();
    this.pick(item);
  }

  private pick(item: string): void {
    const field = this.field();
    if (!field) {
      return;
    }
    this.open.set(false);
    this.picking = true;
    field.value = item;
    field.dispatchEvent(new Event('input', { bubbles: true }));
    field.dispatchEvent(new Event('change', { bubbles: true }));
    this.picking = false;
  }

  private onKeydown(event: KeyboardEvent): void {
    const count = this.items().length;
    const item = this.visible() ? this.items()[this.active()] : undefined;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (count === 0) {
        return;
      }
      event.preventDefault();
      if (!this.open()) {
        this.show();
        return;
      }
      const step = event.key === 'ArrowDown' ? 1 : -1;
      this.active.update((i) => (i < 0 && step < 0 ? count - 1 : (i + step + count) % count));
    } else if (event.key === 'Enter') {
      if (item !== undefined) {
        event.preventDefault();
        event.stopPropagation();
        this.pick(item);
      }
      this.open.set(false);
    } else if (event.key === 'Tab' && item !== undefined) {
      this.pick(item);
    } else if (event.key === 'Escape' && this.visible()) {
      event.preventDefault();
      event.stopPropagation();
      this.open.set(false);
    }
  }

  private field(): HTMLInputElement | null {
    return this.host.querySelector('input');
  }

  private place(list: HTMLUListElement): void {
    // The list may be gone before the render that was to place it.
    if (!list.isConnected) {
      return;
    }
    if (typeof list.showPopover === 'function' && !list.matches(':popover-open')) {
      list.showPopover();
    }
    this.position(list);
  }

  /** Under the field, as wide as it at least, above when the room below is too short. */
  private position(list: HTMLUListElement): void {
    const field = this.field();
    if (!field) {
      return;
    }
    const rect = field.getBoundingClientRect();
    const margin = 8;
    const below = window.innerHeight - rect.bottom - margin;
    const above = rect.top - margin;
    list.style.maxHeight = '';
    const height = list.scrollHeight;
    const flip = below < Math.min(height, 200) && above > below;
    const room = Math.min(flip ? above : below, 320);
    list.style.minWidth = `${rect.width}px`;
    list.style.maxHeight = `${room}px`;
    list.style.left = `${Math.max(margin, Math.min(rect.left, window.innerWidth - list.offsetWidth - margin))}px`;
    list.style.top = flip ? `${rect.top - Math.min(height, room) - 2}px` : `${rect.bottom + 2}px`;
  }
}
