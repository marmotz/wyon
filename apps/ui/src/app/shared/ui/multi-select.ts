import { Component, computed, input, model } from '@angular/core';
import { matchSegments } from './match-segments';
import { SelectShell, type ShellItem } from './select-shell';

export interface MultiSelectOption {
  id: string;
  label: string;
  /** SVG path of an optional icon. */
  icon?: string;
  count?: number;
}

/** Drop-down to tick several options, each with a check box and an optional icon and count. Stays open while picking. */
@Component({
  selector: 'wyon-multi-select',
  imports: [SelectShell],
  styles: `
    .icon { flex: none; width: 0.95rem; height: 0.95rem; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; opacity: 0.85; }
    .grow { flex: 1 1 auto; min-width: 0; white-space: normal; }
    strong { font-weight: 700; }
    .count { flex: none; font-size: 0.78rem; color: var(--muted); }
    .check { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 1rem; height: 1rem; border: 1px solid var(--muted); border-radius: 3px; background: var(--bg); }
    .check.on { border-color: var(--text); background: var(--surface-2); }
    .check svg { width: 0.8rem; height: 0.8rem; fill: none; stroke: currentColor; stroke-width: 3; stroke-linecap: round; stroke-linejoin: round; }
  `,
  template: `
    <ng-template #triggerTpl><span class="grow">{{ value().size === 0 ? label() : summary() }}</span></ng-template>
    <ng-template #optionTpl let-item let-query="query">
      @let option = optionOf(item.id);
      <span class="check" [class.on]="value().has(item.id)" aria-hidden="true">
        @if (value().has(item.id)) {
          <svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
        }
      </span>
      @if (option?.icon) {
        <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="option!.icon" /></svg>
      }
      <span class="grow">@for (seg of segments(item.label, query); track $index) {@if (seg.match) {<strong data-testid="suggestion-match">{{ seg.text }}</strong>} @else {<span>{{ seg.text }}</span>}}</span>
      <span class="count">{{ option?.count ?? 0 }}</span>
    </ng-template>
    <wyon-select-shell
      [items]="items()"
      [multiple]="true"
      [selection]="value()"
      [triggerTemplate]="triggerTpl"
      [optionTemplate]="optionTpl"
      [label]="label()"
      [testId]="testId()"
      [searchLabel]="searchLabel()"
      [emptyText]="emptyText()"
      [block]="true"
      (chosen)="toggle($event)"
    />
  `,
  host: { style: 'display: block' },
})
export class MultiSelect {
  readonly options = input.required<readonly MultiSelectOption[]>();
  /** `<testId>` is the trigger, `<testId>-<id>` an option. */
  readonly testId = input.required<string>();
  /** Trigger text while nothing is ticked. */
  readonly label = input('');
  /** Trigger text once something is ticked. */
  readonly summary = input('');
  /** Set on a long list: placeholder of a field that filters the options. */
  readonly searchLabel = input('');
  /** Shown when the search matches no option. */
  readonly emptyText = input('');
  readonly value = model<ReadonlySet<string>>(new Set());

  protected readonly items = computed<readonly ShellItem[]>(() => this.options().map((o) => ({ id: o.id, label: o.label })));

  protected readonly segments = matchSegments;

  protected optionOf(id: string): MultiSelectOption | undefined {
    return this.options().find((o) => o.id === id);
  }

  protected toggle(id: string): void {
    const next = new Set(this.value());
    if (!next.delete(id)) {
      next.add(id);
    }
    this.value.set(next);
  }
}
