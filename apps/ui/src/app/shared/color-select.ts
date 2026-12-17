import { Component, input, model } from '@angular/core';
import { ChoiceSelect, type ChoiceOption } from './choice-select';

/** Colour picker: each choice is a colour dot followed by the name of the colour. */
@Component({
  selector: 'wyon-color-select',
  imports: [ChoiceSelect],
  template: `<wyon-choice-select variant="swatch" [options]="options()" [label]="label()" [theme]="theme()" [(value)]="value" />`,
})
export class ColorSelect {
  readonly options = input.required<readonly ChoiceOption[]>();
  readonly label = input('');
  readonly theme = input<string | null>(null);
  readonly value = model.required<string>();
}
