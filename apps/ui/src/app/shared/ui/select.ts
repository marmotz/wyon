import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, input, model, output } from '@angular/core';
import { SelectShell, type ShellItem } from './select-shell';
import { StatusChip } from './status-chip';

/** One choice of a {@link Select}. `color` is a status colour id, `palette` an interface palette id, `icon` the path of a 24px SVG. */
export interface SelectOption {
  readonly id: string;
  readonly label: string;
  readonly icon?: string;
  readonly color?: string;
  readonly palette?: string;
  /** Any CSS colour, for a dot that is neither a status colour nor a palette. */
  readonly swatch?: string;
  readonly description?: string;
  readonly count?: number;
}

/**
 * Single-choice drop-down.
 * - `plain`: the name, preceded by its icon when it has one.
 * - `swatch`: a round colour dot followed by the name.
 * - `chip`: the option is drawn as a rounded, coloured chip, trigger included.
 * An empty `value` shows `placeholder`, or the `emptyLabel` choice when there is one.
 */
@Component({
  selector: 'wyon-select',
  imports: [StatusChip, SelectShell, NgTemplateOutlet],
  styles: `
    .icon { flex: none; width: 0.95rem; height: 0.95rem; opacity: 0.85; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
    .grow { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
    .text { display: flex; flex-direction: column; min-width: 0; }
    .description { font-size: 0.78rem; font-weight: 400; color: var(--muted); }
    .count { flex: none; font-size: 0.78rem; color: var(--muted); }
  `,
  template: `
    <ng-template #face let-o let-inTrigger="inTrigger">
      @if (variant() === 'swatch') {
        <span class="color-dot" aria-hidden="true" [attr.data-status-color]="o.color" [attr.data-palette]="o.palette" [attr.data-theme]="theme()" [style.--sw]="o.swatch"></span>
      } @else if (o.icon) {
        <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="o.icon" /></svg>
      }
      <span class="grow text">
        <span>{{ o.label }}</span>
        @if (o.description && !inTrigger) {
          <span class="description">{{ o.description }}</span>
        }
      </span>
      @if (o.count !== undefined && !inTrigger) {
        <span class="count">{{ o.count }}</span>
      }
    </ng-template>
    <ng-template #triggerTpl>
      @if (current(); as c) {
        <ng-container *ngTemplateOutlet="face; context: { $implicit: c, inTrigger: true }" />
      } @else {
        <span class="grow">{{ placeholder() }}</span>
      }
    </ng-template>
    <ng-template #optionTpl let-item>
      @if (variant() === 'chip') {
        <span wyon-status-chip [color]="optionOf(item.id)?.color">{{ item.label }}</span>
      } @else {
        <ng-container *ngTemplateOutlet="face; context: { $implicit: optionOf(item.id) ?? item, inTrigger: false }" />
      }
    </ng-template>
    <wyon-select-shell
      [items]="items()"
      [value]="value()"
      [triggerTemplate]="triggerTpl"
      [optionTemplate]="optionTpl"
      [label]="label()"
      [inputId]="inputId()"
      [testId]="testId()"
      [disabled]="disabled()"
      [invalid]="invalid()"
      [block]="block()"
      [chip]="variant() === 'chip'"
      [bare]="bare()"
      [anchor]="anchor()"
      [ring]="variant() === 'plain' && !bare()"
      [color]="current()?.color ?? null"
      (chosen)="pick($event)"
    />
  `,
  host: { '[style.display]': "block() ? 'block' : 'inline-block'" },
})
export class Select {
  readonly options = input.required<readonly SelectOption[]>();
  readonly value = model<string>('');
  readonly variant = input<'plain' | 'swatch' | 'chip'>('plain');
  /** Adds a choice with the empty value, labelled with this text. */
  readonly emptyLabel = input<string | null>(null);
  /** Shown while the value matches no option (no empty choice, or the value is unknown). */
  readonly placeholder = input('');
  readonly label = input('');
  readonly inputId = input('');
  readonly testId = input('');
  readonly disabled = input(false);
  readonly invalid = input(false);
  readonly block = input(false);
  /** Shows the chevron alone as the trigger (a menu opened from a button-like control). */
  readonly bare = input(false);
  /** Element the list hangs from and is as wide as, instead of the trigger. */
  readonly anchor = input<HTMLElement | null>(null);
  /** Interface theme the palette swatches are drawn for. */
  readonly theme = input<string | null>(null);
  /** Emitted at every choice of the user, even on the value already shown. */
  readonly picked = output<string>();

  protected readonly all = computed<readonly SelectOption[]>(() => {
    const empty = this.emptyLabel();
    return empty === null ? this.options() : [{ id: '', label: empty }, ...this.options()];
  });
  protected readonly items = computed<readonly ShellItem[]>(() => this.all().map((o) => ({ id: o.id, label: o.label })));
  protected readonly current = computed(() => this.all().find((o) => o.id === this.value()) ?? null);

  protected optionOf(id: string): SelectOption | undefined {
    return this.all().find((o) => o.id === id);
  }

  protected pick(id: string): void {
    this.value.set(id);
    this.picked.emit(id);
  }
}
