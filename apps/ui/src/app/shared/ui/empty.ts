import { Component } from '@angular/core';

/** Message shown where there is nothing to show yet, on the `<p>` or `<li>` of the place (`class="small"` in a list). */
@Component({
  selector: '[wyon-empty]',
  host: { class: 'muted' },
  template: '<ng-content />',
})
export class Empty {}
