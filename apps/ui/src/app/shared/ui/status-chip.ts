import { Component, input } from '@angular/core';

/**
 * The chip of a progress status, coloured by a status colour id; neutral without one. Its colours are the global
 * `.chip.status` rules, which the status select trigger shares. The label is always shown.
 */
@Component({
  selector: '[wyon-status-chip]',
  template: '<ng-content />',
  host: { class: 'chip status', '[attr.data-color]': 'color() || null' },
})
export class StatusChip {
  readonly color = input<string | null | undefined>(null);
}
