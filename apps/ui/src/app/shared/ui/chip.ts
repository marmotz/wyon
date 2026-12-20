import { Component, ElementRef, booleanAttribute, inject, input, output } from '@angular/core';
import { Button } from './button';

export type ChipTone = 'neutral' | 'danger' | 'accent';
export type ChipRemoveLook = 'link' | 'ghost';

/**
 * A pill holding the projected content. On a `<span>` or `<li>` it is a label; `removable` adds its own remove
 * button. On a `<button>` the whole chip removes what it names (an active filter): handle `click` and give it
 * an accessible name. The neutral look is the global `.chip` rule, shared with the status colours.
 */
@Component({
  selector: '[wyon-chip]',
  imports: [Button],
  template: `
    <ng-content />
    @if (removable()) {
      &ngsp;
      @if (isButton) {
        <span aria-hidden="true">&times;</span>
      } @else if (tone() === 'accent') {
        <button type="button" class="round" [attr.aria-label]="removeLabel() || null" [attr.data-testid]="removeTestId() || null" (click)="onRemove($event)">{{ glyph() }}</button>
      } @else {
        <button type="button" wyon-button [variant]="removeLook()" [class.small]="removeLook() === 'ghost'" [attr.aria-label]="removeLabel() || null" [attr.data-testid]="removeTestId() || null" (click)="onRemove($event)">{{ glyph() }}</button>
      }
    }
  `,
  host: {
    '[class.chip]': '!isButton && tone() !== "accent"',
    '[class.danger]': 'tone() === "danger"',
    '[class.removable]': 'removable() && !isButton && tone() !== "accent"',
    '[class.tag]': 'hash()',
    '[attr.data-tone]': 'tone() === "accent" ? "accent" : null',
    '[attr.data-kind]': 'kind() || null',
  },
  styles: `
    :host([data-tone='accent']) { display: inline-flex; align-items: center; gap: 0.25rem; padding: 0.1rem 0.25rem 0.1rem 0.65rem; border-radius: 999px; background: var(--accent-soft); color: var(--accent); font-size: 0.82rem; font-weight: 600; }
    /* A long label wraps inside the chip; its cross stays beside it. */
    :host(.removable) { display: inline-flex; align-items: center; gap: 0.3rem; max-width: 100%; }
    :host(.removable) button { flex: none; padding: 0 0.15rem; line-height: 1.2; }
    :host([data-tone='accent'])::before { content: '#'; opacity: 0.6; margin-right: -0.2rem; }
    .round { width: 1.2rem; height: 1.2rem; display: grid; place-items: center; border: 0; border-radius: 50%; padding: 0; background: none; line-height: 1; color: inherit; opacity: 0.7; cursor: pointer; }
    .round:hover { opacity: 1; background: color-mix(in srgb, var(--accent) 18%, transparent); }

    :host(button) {
      --kind: var(--muted); display: inline-flex; align-items: center; gap: 0.35rem; padding: 0.15rem 0.6rem; border-radius: 999px;
      border: 1px solid color-mix(in srgb, var(--kind) 55%, var(--border)); background: color-mix(in srgb, var(--kind) 14%, var(--surface-2));
      color: var(--text); font: inherit; font-size: 0.78rem; cursor: pointer;
    }
    :host(button[data-kind='type']) { --kind: #b0702a; }
    :host(button[data-kind='status']) { --kind: #3f8a5a; }
    :host(button[data-kind='tag']) { --kind: #3f6fb0; }
    :host(button:hover) { border-color: var(--muted); }
    :host(button) ::ng-deep .nav-icon { width: 0.8rem; height: 0.8rem; color: var(--kind); opacity: 1; }
  `,
})
export class Chip {
  protected readonly isButton = (inject(ElementRef).nativeElement as HTMLElement).tagName === 'BUTTON';

  readonly tone = input<ChipTone>('neutral');
  /** Prefixes the content with `#`. */
  readonly hash = input(false, { transform: booleanAttribute });
  /** Colour family of a filter chip (`button` only). */
  readonly kind = input<'' | 'type' | 'status' | 'tag' | 'text'>('');
  readonly removable = input(false, { transform: booleanAttribute });
  readonly removeLook = input<ChipRemoveLook>('link');
  readonly glyph = input('×');
  readonly removeLabel = input('');
  readonly removeTestId = input('');
  /** The remove button of a `span` or `li` chip was pressed. */
  readonly removed = output<void>();

  protected onRemove(event: Event): void {
    event.stopPropagation();
    this.removed.emit();
  }
}
