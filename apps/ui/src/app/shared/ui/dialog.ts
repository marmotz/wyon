import { Component, ElementRef, afterNextRender, input, output, viewChild, type OnDestroy } from '@angular/core';

const FOCUSABLE = 'button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select, a[href], [tabindex]:not([tabindex="-1"])';

/**
 * Modal window over a backdrop. The parent renders it while it is open and drops it on `closed`
 * (click on the backdrop or Escape). On opening it focuses the `data-autofocus` element (or the first
 * focusable one inside it), else the first focusable of the window; on closing it gives the focus back,
 * unless something else took it meanwhile.
 */
@Component({
  selector: 'wyon-dialog',
  template: `
    <div class="overlay" (click)="closed.emit()" [attr.data-testid]="testId() || null">
      <div #box class="dialog" role="dialog" aria-modal="true" [attr.aria-label]="label()" (click)="$event.stopPropagation()">
        <ng-content />
      </div>
    </div>
  `,
  styles: `
    :host { display: contents; }
    .overlay { position: fixed; inset: 0; background: rgba(10, 12, 20, 0.45); display: flex; justify-content: center; align-items: flex-start; padding-top: 12vh; z-index: 50; }
    .dialog { background: var(--surface); border-radius: var(--radius-lg); box-shadow: var(--shadow); width: min(42rem, 92vw); padding: 1.5rem 1.75rem; }
    /* the title of a window sits on its padding, without the top margin of a page section */
    .dialog ::ng-deep h2:first-child { margin-top: 0; }
    /* a row of answers, projected with the class \`dialog-actions\`: the buttons share the whole width */
    .dialog ::ng-deep .dialog-actions { display: flex; flex-wrap: wrap; gap: 0.5rem; }
    .dialog ::ng-deep .dialog-actions [wyon-button] { flex: 1 1 auto; justify-content: center; }
  `,
  host: { '(document:keydown.escape)': 'onEscape($event)' },
})
export class Dialog implements OnDestroy {
  readonly label = input.required<string>();
  readonly testId = input('');
  readonly closed = output<void>();

  private readonly box = viewChild.required<ElementRef<HTMLElement>>('box');
  private readonly opener = document.activeElement as HTMLElement | null;

  constructor() {
    afterNextRender(() => {
      const box = this.box().nativeElement;
      const marked = box.querySelector<HTMLElement>('[data-autofocus]');
      const target = marked?.matches(FOCUSABLE) ? marked : (marked?.querySelector<HTMLElement>(FOCUSABLE) ?? box.querySelector<HTMLElement>(FOCUSABLE));
      target?.focus();
    });
  }

  ngOnDestroy(): void {
    // The window is already out of the document: the focus fell back to the body unless something took it.
    if (document.activeElement === document.body) {
      this.opener?.focus();
    }
  }

  protected onEscape(event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    this.closed.emit();
  }
}
