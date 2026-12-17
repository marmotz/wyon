import { Component, computed, inject, input, model } from '@angular/core';
import { StatusStore } from '../core/project/status-store';
import { ChoiceSelect, type ChoiceOption } from './choice-select';

/**
 * Progress status picker: the trigger and the options are drawn as the rounded, coloured status chip,
 * so the colour is visible in the field itself. An empty value means "no status".
 */
@Component({
  selector: 'wyon-status-select',
  imports: [ChoiceSelect],
  template: `<wyon-choice-select variant="chip" [options]="options()" [label]="label()" [value]="value() ?? ''" (valueChange)="value.set($event === '' ? null : $event)" />`,
})
export class StatusSelect {
  private readonly store = inject(StatusStore);

  readonly label = input('');
  /** Text of the "no status" choice. */
  readonly emptyLabel = input('-');
  readonly value = model<string | null | undefined>(null);

  protected readonly options = computed<readonly ChoiceOption[]>(() => {
    const list: ChoiceOption[] = [{ id: '', label: this.emptyLabel() }, ...this.store.statuses().map((s) => ({ id: s.id, label: this.store.label(s.id), color: s.color }))];
    const current = this.value();
    // A status the project no longer defines stays selectable as what it is, so it is not silently replaced.
    return current && !list.some((o) => o.id === current) ? [...list, { id: current, label: this.store.label(current) }] : list;
  });
}
