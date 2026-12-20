import { Component, ElementRef, afterEveryRender, input, output, viewChild } from '@angular/core';
import { Card } from './card';

/** Floating menu at a pointer position; it keeps the focus where it is. Any click or Escape closes it. */
@Component({
  selector: 'wyon-context-menu',
  imports: [Card],
  template: `
    <div #menu wyon-card class="context-menu" role="menu" [style.left.px]="x()" [style.top.px]="y()" [attr.data-testid]="testId() || null">
      <ng-content />
    </div>
  `,
  styles: `
    :host { display: contents; }
    .context-menu { position: fixed; z-index: 60; min-width: 16rem; padding: 0.25rem; box-shadow: var(--shadow); }
  `,
  host: { '(window:click)': 'closed.emit()', '(document:keydown.escape)': 'closed.emit()' },
})
export class ContextMenu {
  readonly x = input.required<number>();
  readonly y = input.required<number>();
  readonly testId = input('');
  readonly closed = output<void>();

  private readonly menu = viewChild.required('menu', { read: ElementRef<HTMLElement> });

  constructor() {
    // A menu opened near the bottom of the window is moved up so that all its entries stay reachable.
    afterEveryRender(() => {
      const element = this.menu().nativeElement;
      const room = window.innerHeight - element.offsetHeight - 8;
      if (this.y() > room) element.style.top = `${Math.max(8, room)}px`;
    });
  }
}
