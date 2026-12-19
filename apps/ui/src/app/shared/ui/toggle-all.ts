import { Component, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { Button } from './button';
import { Icon } from './icon';

/** "Collapse all" or "Expand all" of a list of foldable blocks; `expanded` tells whether any of them is open. */
@Component({
  selector: 'wyon-toggle-all',
  imports: [Button, Icon, TranslocoPipe],
  host: { style: 'display: contents' },
  template: `
    <button type="button" wyon-button variant="ghost" size="sm" class="toggle-all" (click)="toggled.emit()" [attr.data-testid]="testId() || null">
      @if (expanded()) {
        <svg wyon-icon name="collapse-all" data-testid="icon-collapse-all"></svg>
      } @else {
        <svg wyon-icon name="expand-all" data-testid="icon-expand-all"></svg>
      }
      {{ (expanded() ? 'bible.collapse-all' : 'bible.expand-all') | transloco }}
    </button>
  `,
})
export class ToggleAll {
  readonly expanded = input.required<boolean>();
  readonly testId = input('');
  readonly toggled = output<void>();
}
