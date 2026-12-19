import { NgTemplateOutlet } from '@angular/common';
import { Component, ElementRef, Injector, afterNextRender, effect, inject, input, model, output, signal, viewChild, type TemplateRef } from '@angular/core';

/** What the shell needs to know about an option: enough for the keyboard and the type-ahead, nothing about its look. */
export interface ShellItem {
  readonly id: string;
  readonly label: string;
}

let nextId = 0;

/**
 * Trigger button plus popover list shared by every drop-down: opening, closing, positioning and keyboard.
 * It knows neither the options nor how they look: the content of the trigger and of an option come from
 * the templates of the component built on top of it.
 */
@Component({
  selector: 'wyon-select-shell',
  imports: [NgTemplateOutlet],
  host: { '[class.block]': 'block()' },
  styles: `
    :host { position: relative; display: inline-block; max-width: 100%; }
    :host(.block) { display: block; }
    .trigger {
      display: flex; align-items: center; gap: 0.5rem; width: 100%; box-sizing: border-box; text-align: left; cursor: pointer;
      padding: 0.5rem 0.6rem 0.5rem 0.7rem; background: var(--surface); color: inherit; border: 1px solid var(--border); border-radius: var(--radius); font-weight: 400;
    }
    .trigger:focus-visible { border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-soft); outline: none; }
    /* A former native drop-down keeps its ring however it got the focus (click, autofocus, keyboard). */
    .trigger.ring[aria-expanded='false']:focus { border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-soft); outline: none; }
    .trigger.invalid, .trigger.invalid:focus { border-color: var(--danger); }
    .trigger:disabled { cursor: default; }
    .trigger.bare { width: 2.4rem; height: 2.4rem; padding: 0; justify-content: center; background: transparent; border-color: transparent; color: inherit; }
    .trigger.bare:hover:not(:disabled) { background: color-mix(in srgb, var(--accent) 14%, transparent); }
    .trigger.bare .content { display: none; }
    .trigger.bare .chevron { width: 1.2rem; height: 1.2rem; color: inherit; }
    .trigger.chip { border-radius: 999px; font-size: 0.85rem; font-weight: 600; padding: 0.4rem 0.6rem 0.4rem 0.9rem; }
    .content { flex: 1 1 auto; min-width: 0; display: flex; align-items: center; gap: 0.5rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .chevron { flex: none; width: 0.9rem; height: 0.9rem; color: #8a8578; }
    .menu {
      position: fixed; inset: auto; margin: 0; z-index: 30; box-sizing: border-box; overflow-y: auto; list-style: none;
      padding: 0.25rem; background: var(--bg); color: var(--text); border: 1px solid var(--border); border-radius: var(--radius); box-shadow: 0 4px 14px rgba(0, 0, 0, 0.12);
      width: max-content; max-width: calc(100vw - 1rem);
    }
    .option { display: flex; align-items: center; gap: 0.5rem; padding: 0.4rem 0.6rem; font-weight: 400; border-radius: calc(var(--radius) - 2px); cursor: pointer; white-space: nowrap; }
    .option + .option { margin-top: 0.1rem; }
    /* Lists with a drawing before the name (icon, dot, check box) are menus: heavier names. */
    .menu:has(.icon) .option, .menu:has(.color-dot) .option, .menu:has(.check) .option { font-weight: 500; }
    /* Dot and chip rows are a little taller and further apart. */
    .menu:has(.chip.status) { padding: 0.4rem; }
    .menu:has(.color-dot) .option, .menu:has(.chip.status) .option { border: 1px solid transparent; }
    .menu:has(.color-dot) .option + .option, .menu:has(.chip.status) .option + .option { margin-top: 0.15rem; }
    .option:hover, .menu.kbd .option.active { background: var(--surface); }
    .option[aria-selected='true'], .option[aria-selected='true']:hover { background: var(--accent-soft); color: var(--accent); font-weight: 600; }
  `,
  template: `
    <button
      #trigger
      type="button"
      class="trigger"
      [class.ring]="ring()"
      [class.chip]="chip()"
      [class.bare]="bare()"
      [class.status]="chip()"
      [class.invalid]="invalid()"
      [attr.id]="inputId() || null"
      [attr.data-testid]="testId() || null"
      [attr.data-value]="value()"
      [attr.data-color]="chip() ? color() : null"
      [disabled]="disabled()"
      aria-haspopup="listbox"
      [attr.aria-expanded]="open()"
      [attr.aria-controls]="open() ? uid + '-list' : null"
      [attr.aria-activedescendant]="open() && active() >= 0 ? uid + '-opt-' + active() : null"
      [attr.aria-label]="label() || null"
      [attr.aria-invalid]="invalid() ? 'true' : null"
      (click)="toggle()"
      (keydown)="onKeydown($event)"
    >
      <span class="content"><ng-container *ngTemplateOutlet="triggerTemplate()" /></span>
      <svg class="chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
    </button>
    @if (open()) {
      <ul #list popover="auto" class="menu" [class.kbd]="kbd()" role="listbox" [attr.id]="uid + '-list'" [attr.aria-multiselectable]="multiple() ? 'true' : null" [attr.aria-label]="label() || null" (toggle)="onToggle($event)">
        @for (item of items(); track item.id; let i = $index) {
          <li
            class="option"
            role="option"
            [attr.id]="uid + '-opt-' + i"
            [class.active]="i === active()"
            [attr.aria-selected]="isSelected(item.id)"
            [attr.data-testid]="testId() ? testId() + '-' + item.id : null"
            [attr.data-value]="item.id"
            (mousedown)="$event.preventDefault()"
            (click)="choose(item.id)"
          >
            <ng-container *ngTemplateOutlet="optionTemplate(); context: { $implicit: item }" />
          </li>
        }
      </ul>
    }
  `,
})
export class SelectShell {
  readonly items = input.required<readonly ShellItem[]>();
  /** Id of the chosen item, to mark it and to start the keyboard on it. */
  readonly value = input('');
  readonly triggerTemplate = input.required<TemplateRef<unknown>>();
  readonly optionTemplate = input.required<TemplateRef<{ $implicit: ShellItem }>>();
  readonly label = input('');
  readonly inputId = input('');
  readonly testId = input('');
  readonly disabled = input(false);
  readonly invalid = input(false);
  readonly block = input(false);
  /** Draws the trigger as a rounded chip coloured by `color` (a status colour id). */
  readonly chip = input(false);
  readonly color = input<string | null>(null);
  /** Draws the trigger as its chevron alone, without box or content. */
  readonly bare = input(false);
  /** Draws the focus ring on any focus, not only a keyboard one. */
  readonly ring = input(false);
  /** Element the list hangs from and is as wide as, instead of the trigger. */
  readonly anchor = input<HTMLElement | null>(null);
  /** Several items can be chosen: the list stays open after a choice and `selection` marks the chosen ones. */
  readonly multiple = input(false);
  readonly selection = input<ReadonlySet<string>>(new Set());
  readonly open = model(false);
  /** Emitted for every choice of the user, the already chosen item included. */
  readonly chosen = output<string>();

  protected readonly uid = `wyon-select-${nextId++}`;
  protected readonly active = signal(-1);
  /** The active row is only drawn once the keyboard drives the list: on open nothing is highlighted but the choice and the hovered row. */
  protected readonly kbd = signal(false);

  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');
  private readonly list = viewChild<ElementRef<HTMLUListElement>>('list');
  private readonly injector = inject(Injector);
  private closedAt = 0;
  private typed = '';
  private typedTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    effect((onCleanup) => {
      const list = this.list()?.nativeElement;
      if (list) {
        afterNextRender(() => this.place(list), { injector: this.injector });
        // The list lives in the top layer, outside the scrolling content: it follows the trigger when the page scrolls or resizes.
        const follow = (event: Event) => {
          if (!list.contains(event.target as Node)) {
            this.position(list);
          }
        };
        document.addEventListener('scroll', follow, true);
        window.addEventListener('resize', follow);
        onCleanup(() => {
          document.removeEventListener('scroll', follow, true);
          window.removeEventListener('resize', follow);
        });
      }
    });
  }

  protected toggle(): void {
    // A click on the trigger while the list is open first light-dismisses the popover: it must not reopen it.
    if (this.open() || Date.now() - this.closedAt < 150) {
      this.close(false);
    } else {
      this.show();
    }
  }

  protected choose(id: string): void {
    this.chosen.emit(id);
    if (!this.multiple()) {
      this.close(true);
    }
  }

  protected isSelected(id: string): boolean {
    return this.multiple() ? this.selection().has(id) : id === this.value();
  }

  protected onToggle(event: Event): void {
    if ((event as ToggleEvent).newState === 'closed' && this.open()) {
      this.closedAt = Date.now();
      this.open.set(false);
    }
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (this.disabled() || event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }
    this.kbd.set(true);
    const last = this.items().length - 1;
    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowUp': {
        event.preventDefault();
        if (!this.open()) {
          this.show();
        } else {
          const step = event.key === 'ArrowDown' ? 1 : -1;
          this.activate(Math.min(last, Math.max(0, this.active() + step)));
        }
        return;
      }
      case 'Home':
      case 'End':
        event.preventDefault();
        this.show();
        this.activate(event.key === 'Home' ? 0 : last);
        return;
      case 'Enter':
      case ' ':
        if (event.key === ' ' && this.typed) {
          break;
        }
        event.preventDefault();
        if (!this.open()) {
          this.show();
        } else if (this.items()[this.active()]) {
          this.choose(this.items()[this.active()]!.id);
        }
        return;
      case 'Escape':
        if (this.open()) {
          // Escape closes the list only: a dialog around the select must stay open.
          event.preventDefault();
          event.stopPropagation();
          this.close(true);
        }
        return;
      case 'Tab':
        this.close(false);
        return;
    }
    if (event.key.length === 1) {
      this.typeAhead(event.key);
    }
  }

  private show(): void {
    if (this.disabled()) {
      return;
    }
    const selected = this.items().findIndex((item) => item.id === this.value());
    this.active.set(selected >= 0 ? selected : 0);
    this.kbd.set(false);
    this.open.set(true);
  }

  private close(refocus: boolean): void {
    const list = this.list()?.nativeElement;
    this.open.set(false);
    if (list && typeof list.hidePopover === 'function' && list.matches(':popover-open')) {
      list.hidePopover();
    }
    if (refocus) {
      this.trigger().nativeElement.focus();
    }
  }

  private activate(index: number): void {
    this.active.set(index);
    document.getElementById(`${this.uid}-opt-${index}`)?.scrollIntoView?.({ block: 'nearest' });
  }

  private typeAhead(char: string): void {
    this.typed += char.toLowerCase();
    clearTimeout(this.typedTimer);
    this.typedTimer = setTimeout(() => (this.typed = ''), 500);
    const index = this.items().findIndex((item) => item.label.trim().toLowerCase().startsWith(this.typed));
    if (index >= 0) {
      if (!this.open()) {
        this.show();
      }
      this.activate(index);
    }
  }

  /** Shows the list in the top layer under the trigger (above it when the space below is short), at least as wide as the trigger. */
  private place(list: HTMLElement): void {
    this.position(list);
    if (typeof list.showPopover === 'function' && !list.matches(':popover-open')) {
      list.showPopover();
    }
    this.align(list);
    document.getElementById(`${this.uid}-opt-${this.active()}`)?.scrollIntoView?.({ block: 'nearest' });
  }

  /** Puts the list under (or above) the trigger; called again while the page scrolls. */
  private position(list: HTMLElement): void {
    const rect = this.box();
    const below = window.innerHeight - rect.bottom - 8;
    const above = rect.top - 8;
    const up = below < 160 && above > below;
    list.style.left = `${Math.max(8, rect.left)}px`;
    list.style.minWidth = `${rect.width}px`;
    list.style.maxHeight = `${Math.max(80, up ? above : below)}px`;
    if (up) {
      list.style.top = 'auto';
      list.style.bottom = `${window.innerHeight - rect.top + 4}px`;
    } else {
      list.style.bottom = 'auto';
      list.style.top = `${rect.bottom + 4}px`;
    }
    this.align(list);
  }

  private align(list: HTMLElement): void {
    const rect = this.box();
    // Multi-choice lists hang from the trigger's right edge (as before), and no list runs off the window.
    const width = list.getBoundingClientRect().width;
    if (width > 0) {
      const left = this.multiple() ? rect.right - width : rect.left;
      list.style.left = `${Math.max(8, Math.min(left, window.innerWidth - width - 8))}px`;
    }
  }

  private box(): DOMRect {
    return (this.anchor() ?? this.trigger().nativeElement).getBoundingClientRect();
  }
}
