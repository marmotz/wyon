import { Component, ElementRef, computed, inject, input, output } from '@angular/core';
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

/**
 * A tab list. Left, right, Home and End move between the tabs and select them; only the selected tab is in the
 * tab order. Projected content follows the tabs (a "new" button for instance).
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
        <span class="tab" [class.active]="item.id === active()">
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
    :host([data-variant='document']) {
      display: flex; gap: 0.25rem; padding: 0.35rem 0.75rem 0; border-bottom: 1px solid var(--ed-border, var(--border));
      background: var(--surface); overflow-x: auto;
    }
    .tab { display: inline-flex; align-items: center; border: 1px solid transparent; border-bottom: none; border-radius: var(--radius) 6px 0 0; }
    .tab.active { background: var(--ed-bg, var(--surface)); border-color: var(--ed-border, var(--border)); font-weight: 700; }
    .tab-label { max-width: 14rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  `,
})
export class Tabs {
  readonly items = input.required<readonly TabItem[]>();
  readonly active = input<string | null>(null);
  readonly label = input.required<string>();
  readonly variant = input<TabsVariant>('views');
  readonly picked = output<string>();
  readonly closed = output<string>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** The tab that holds the place of the list in the tab order. */
  protected readonly current = computed(() => {
    const items = this.items();
    return (items.find((item) => item.id === this.active()) ?? items[0])?.id;
  });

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
