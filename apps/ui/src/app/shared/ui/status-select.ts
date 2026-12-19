import { Component, computed, inject, input, model } from '@angular/core';
import { StatusStore } from '../../core/project/status-store';
import { Select, type SelectOption } from './select';

/**
 * Progress status picker: the trigger and the options are drawn as the rounded, coloured status chip,
 * so the colour is visible in the field itself. An empty value means "no status".
 */
@Component({
  selector: 'wyon-status-select',
  imports: [Select],
  template: `<wyon-select variant="chip" [options]="options()" [emptyLabel]="emptyLabel()" [label]="label()" [testId]="testId()" [block]="true" [value]="value() ?? ''" (valueChange)="value.set($event === '' ? null : $event)" />`,
})
export class StatusSelect {
  private readonly store = inject(StatusStore);

  readonly label = input('');
  /** `<testId>` is the trigger, `<testId>-<status>` an option (`<testId>-` for "no status"). */
  readonly testId = input('');
  /** Text of the "no status" choice. */
  readonly emptyLabel = input('-');
  readonly value = model<string | null | undefined>(null);

  protected readonly options = computed<readonly SelectOption[]>(() => {
    const list: SelectOption[] = this.store.statuses().map((s) => ({ id: s.id, label: this.store.label(s.id), color: s.color }));
    const current = this.value();
    // A status the project no longer defines stays selectable as what it is, so it is not silently replaced.
    return current && !list.some((o) => o.id === current) ? [...list, { id: current, label: this.store.label(current) }] : list;
  });
}
