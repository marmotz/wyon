import { Component, computed, inject, input, model } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslocoService } from '@jsverse/transloco';
import type { SheetType } from '@wyon/core';
import { SHEET_TYPE_ICONS } from '../../bible/sheet-type-icons';
import { Select, type SelectOption } from './select';

/** Drop-down to pick a sheet type, each option with its icon. */
@Component({
  selector: 'wyon-type-select',
  imports: [Select],
  template: `<wyon-select [options]="options()" [value]="value()" (valueChange)="value.set($any($event))" [label]="label()" [testId]="testId()" [bare]="bare()" [anchor]="anchor()" [block]="!bare()" />`,
})
export class TypeSelect {
  private readonly transloco = inject(TranslocoService);
  private readonly lang = toSignal(this.transloco.langChanges$);

  readonly types = input.required<readonly SheetType[]>();
  readonly label = input('');
  /** `<testId>` is the trigger, `<testId>-<type>` an option. */
  readonly testId = input('');
  /** Only the chevron as trigger, for a menu attached to another control. */
  readonly bare = input(false);
  /** Element the list hangs from and is as wide as, instead of the trigger. */
  readonly anchor = input<HTMLElement | null>(null);
  readonly value = model.required<SheetType>();

  protected readonly options = computed<SelectOption[]>(() => {
    this.lang();
    return this.types().map((type) => ({ id: type, label: this.transloco.translate(`sheet.type.${type}`), icon: SHEET_TYPE_ICONS[type] }));
  });
}
