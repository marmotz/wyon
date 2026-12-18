import { Component, input, model } from '@angular/core';
import { Select, type SelectOption } from './select';

/** Colour picker: each choice is a colour dot followed by the name of the colour. */
@Component({
  selector: 'wyon-color-select',
  imports: [Select],
  template: `<wyon-select variant="swatch" [options]="options()" [label]="label()" [theme]="theme()" [testId]="testId()" [block]="true" [(value)]="value" />`,
})
export class ColorSelect {
  readonly options = input.required<readonly SelectOption[]>();
  readonly label = input('');
  /** `<testId>` is the trigger, `<testId>-<id>` an option. */
  readonly testId = input('');
  readonly theme = input<string | null>(null);
  readonly value = model.required<string>();
}
