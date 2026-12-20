import { Component, ElementRef, input, output, signal, viewChild } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { Button } from './button';

/**
 * Confirmation of a destructive action, in a popover under its trigger, or above it when there is no room below
 * (top layer, never clipped).
 * Call `open(trigger)`; `confirmed` fires on the danger button. Escape, an outside click and Cancel close it.
 */
@Component({
  selector: 'wyon-confirm',
  imports: [Button, TranslocoPipe],
  template: `
    <div #popover popover="auto" class="delete-popover" role="alertdialog" (toggle)="isOpen.set($any($event).newState === 'open')">
      <p class="delete-message">{{ message() }}</p>
      <div class="delete-actions">
        <button type="button" wyon-button (click)="close()">{{ 'common.cancel' | transloco }}</button>
        <button type="button" wyon-button variant="danger" (click)="confirmed.emit()" [attr.data-testid]="testId() || null">{{ confirmLabel() }}</button>
      </div>
    </div>
  `,
  styles: `
    :host { display: contents; }
    .delete-popover { position: fixed; inset: auto; margin: 0; max-width: min(22rem, calc(100vw - 1rem)); padding: 0.9rem 1rem; color: var(--text); background: var(--bg); border: 1px solid var(--border); border-radius: var(--radius); box-shadow: 0 8px 24px rgba(0, 0, 0, 0.18); }
    .delete-message { margin: 0 0 0.8rem; }
    .delete-actions { display: flex; justify-content: flex-end; gap: 0.5rem; }
  `,
})
export class Confirm {
  readonly message = input.required<string>();
  readonly confirmLabel = input.required<string>();
  readonly testId = input('');
  readonly confirmed = output<void>();
  readonly isOpen = signal(false);

  private readonly popover = viewChild.required<ElementRef<HTMLElement>>('popover');

  open(anchor: HTMLElement): void {
    const popover = this.popover().nativeElement;
    const rect = anchor.getBoundingClientRect();
    popover.style.top = `${rect.bottom + 6}px`;
    popover.style.right = `${Math.max(8, window.innerWidth - rect.right)}px`;
    this.isOpen.set(true);
    if (typeof popover.showPopover === 'function' && !popover.matches(':popover-open')) {
      popover.showPopover();
    }
    // Near the bottom of the window there is no room under the trigger: go above it.
    if (rect.bottom + 6 + popover.offsetHeight > window.innerHeight) {
      popover.style.top = `${Math.max(8, rect.top - 6 - popover.offsetHeight)}px`;
    }
  }

  close(): void {
    const popover = this.popover().nativeElement;
    this.isOpen.set(false);
    if (typeof popover.hidePopover === 'function' && popover.matches(':popover-open')) {
      popover.hidePopover();
    }
  }
}
