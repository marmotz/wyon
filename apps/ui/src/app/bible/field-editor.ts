import { Component, computed, inject, input, output } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import type { FieldDef, SheetSummary, TextSummary } from '@wyon/core';
import { LanguageService } from '../core/i18n/i18n';
import { Select, type SelectOption } from '../shared/ui/select';
import { datePlaceholder, formatDate, parseDate } from './date-format';

interface Nickname {
  name: string;
  context?: string;
}

interface Identity {
  firstName?: string;
  lastName?: string;
  context?: string;
  nicknames?: Nickname[];
}

interface Option {
  readonly id: string;
  readonly label: string;
}

const clean = <T extends object>(obj: T): T => Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined && v !== '')) as T;

/**
 * Editor of one field of a sheet, chosen by the kind of the field (sheet-types.md). It edits where the value
 * is displayed (ux-principles.md) and reports the new value; an empty value is reported as `undefined`.
 */
@Component({
  selector: 'wyon-field-editor',
  imports: [TranslocoPipe, Select],
  template: `
    <div class="field-editor" [class.invalid]="problem()" [attr.data-testid]="'field-' + def().name">
      <label [for]="'f-' + def().name">{{ 'sheet.field.' + def().name | transloco }}</label>
      @switch (def().kind) {
        @case ('text') {
          <textarea [id]="'f-' + def().name" rows="2" [value]="asText()" (input)="emitText($event)"></textarea>
        }
        @case ('date') {
          <div class="date-field">
            <input [id]="'f-' + def().name" type="text" [placeholder]="placeholder()" [value]="shownDate()" (input)="emitDate($event)" />
            <button type="button" class="date-pick" [attr.aria-label]="'sheet.pick-date' | transloco" (click)="openPicker(picker)" data-testid="date-pick">
              <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5" width="16" height="15" rx="2" /><path d="M4 10h16M9 3v4M15 3v4" /></svg>
            </button>
            <input #picker class="date-native" type="date" tabindex="-1" aria-hidden="true" [value]="fullDate()" (change)="pickDate($event)" data-testid="date-native" />
          </div>
        }
        @case ('enum') {
          <wyon-select [label]="'sheet.field.' + def().name | transloco" [inputId]="'f-' + def().name" [invalid]="!!problem()" [block]="true" [options]="enumOptions()" emptyLabel="" [value]="asText()" (picked)="emitId($event)" [testId]="'f-' + def().name" />
        }
        @case ('sheet') {
          <wyon-select [label]="'sheet.field.' + def().name | transloco" [inputId]="'f-' + def().name" [invalid]="!!problem()" [block]="true" [options]="sheetOptions()" emptyLabel="" [value]="asText()" (picked)="emitId($event)" [testId]="'f-' + def().name" />
        }
        @case ('text-ref') {
          <wyon-select [label]="'sheet.field.' + def().name | transloco" [inputId]="'f-' + def().name" [invalid]="!!problem()" [block]="true" [options]="textOptions()" emptyLabel="" [value]="asText()" (picked)="emitId($event)" [testId]="'f-' + def().name" />
        }
        @case ('paths') {
          <textarea [id]="'f-' + def().name" rows="2" [value]="asList().join('\\n')" (input)="emitLines($event)"></textarea>
        }
        @case ('identities') {
          <div class="identities">
            @for (identity of identities(); track $index; let i = $index) {
              <fieldset class="identity" data-testid="identity">
                <div class="row wrap">
                  <input type="text" [attr.aria-label]="'sheet.identity.first-name' | transloco" [placeholder]="'sheet.identity.first-name' | transloco" [value]="identity.firstName ?? ''" (input)="setIdentity(i, 'firstName', $event)" data-testid="identity-first" />
                  <input type="text" [attr.aria-label]="'sheet.identity.last-name' | transloco" [placeholder]="'sheet.identity.last-name' | transloco" [value]="identity.lastName ?? ''" (input)="setIdentity(i, 'lastName', $event)" />
                  <input type="text" [attr.aria-label]="'sheet.identity.context' | transloco" [placeholder]="'sheet.identity.context' | transloco" [value]="identity.context ?? ''" (input)="setIdentity(i, 'context', $event)" />
                </div>
                @for (nick of identity.nicknames ?? []; track $index; let j = $index) {
                  <div class="row wrap nick">
                    <input type="text" [attr.aria-label]="'sheet.identity.nickname' | transloco" [placeholder]="'sheet.identity.nickname' | transloco" [value]="nick.name" (input)="setNickname(i, j, 'name', $event)" />
                    <input type="text" [attr.aria-label]="'sheet.identity.context' | transloco" [placeholder]="'sheet.identity.context' | transloco" [value]="nick.context ?? ''" (input)="setNickname(i, j, 'context', $event)" />
                    <button type="button" class="btn ghost icon-btn danger-icon" [title]="'sheet.identity.delete-nickname' | transloco" [attr.aria-label]="'sheet.identity.delete-nickname' | transloco" (click)="removeNickname(i, j)" data-testid="nickname-remove">
                      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" /></svg>
                    </button>
                  </div>
                }
                <div class="identity-actions">
                  <button type="button" class="btn ghost" (click)="addNickname(i)" data-testid="nickname-add">{{ 'sheet.identity.add-nickname' | transloco }}</button>
                  <button type="button" class="btn ghost icon-btn danger-icon" [title]="'sheet.identity.delete' | transloco" [attr.aria-label]="'sheet.identity.delete' | transloco" (click)="removeIdentity(i)" data-testid="identity-remove">
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" /></svg>
                  </button>
                </div>
              </fieldset>
            }
            <button type="button" class="btn" (click)="addIdentity()" data-testid="identity-add">{{ 'sheet.identity.add' | transloco }}</button>
          </div>
        }
        @default {
          <div class="multi">
            <ul class="plain chips">
              @for (id of asList(); track id) {
                <li class="chip">
                  {{ labelOf(id) }}
                  <button type="button" class="btn ghost small" [attr.aria-label]="'sheet.remove-value' | transloco" (click)="removeId(id)" data-testid="multi-remove">&times;</button>
                </li>
              }
            </ul>
            <wyon-select [label]="'sheet.add-value' | transloco" [inputId]="'f-' + def().name" [invalid]="!!problem()" [options]="multiOptions()" value="" [placeholder]="'sheet.add-value' | transloco" (picked)="addId($event)" testId="multi-add" />
          </div>
        }
      }
      @if (problem(); as p) {
        <p class="error small" role="alert" data-testid="field-problem">{{ p }}</p>
      }
    </div>
  `,
})
export class FieldEditor {
  readonly def = input.required<FieldDef>();
  readonly value = input<unknown>(undefined);
  readonly sheets = input<readonly SheetSummary[]>([]);
  readonly texts = input<readonly TextSummary[]>([]);
  /** The sheet being edited, which cannot point to itself. */
  readonly selfId = input<string>('');
  /** Text of a problem to show in red (invalid value, reported by the consistency check). */
  readonly problem = input<string | null>(null);
  readonly valueChange = output<unknown>();

  protected readonly sheetOptions = computed<Option[]>(() =>
    this.sheets().filter((s) => s.id !== this.selfId()).map((s) => ({ id: s.id, label: s.title || s.id })),
  );
  protected readonly enumOptions = computed<SelectOption[]>(() => {
    this.lang();
    return (this.def().values ?? []).map((v) => ({ id: v, label: this.transloco.translate(`sheet.enum.${this.def().name}.${v}`) }));
  });
  protected readonly textOptions = computed<Option[]>(() => this.texts().map((t) => ({ id: t.id, label: t.title || t.id })));
  protected readonly multiOptions = computed<Option[]>(() => {
    const kind = this.def().kind;
    const taken = new Set(this.asList());
    const all = kind === 'sheets' ? this.sheetOptions() : kind === 'texts' ? this.textOptions() : [...this.sheetOptions(), ...this.textOptions()];
    return all.filter((o) => !taken.has(o.id));
  });
  protected readonly identities = computed<Identity[]>(() => (Array.isArray(this.value()) ? (this.value() as Identity[]) : []));

  private readonly language = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);
  private readonly lang = toSignal(this.transloco.langChanges$);
  protected readonly placeholder = computed(() => datePlaceholder(this.language.active()));

  /** The stored date written the way the interface language does. */
  protected shownDate(): string {
    return formatDate(this.asText(), this.language.active());
  }

  protected emitDate(event: Event): void {
    const text = parseDate((event.target as HTMLInputElement).value, this.language.active());
    this.valueChange.emit(text === '' ? undefined : text);
  }

  protected asText(): string {
    return typeof this.value() === 'string' ? (this.value() as string) : '';
  }

  /** The value when it is a full date (the native picker only knows those). */
  protected fullDate(): string {
    return /^\d{4}-\d{2}-\d{2}$/.test(this.asText()) ? this.asText() : '';
  }

  protected openPicker(picker: HTMLInputElement): void {
    if (typeof picker.showPicker === 'function') {
      picker.showPicker();
    } else {
      picker.focus();
    }
  }

  protected pickDate(event: Event): void {
    const text = (event.target as HTMLInputElement).value;
    this.valueChange.emit(text === '' ? undefined : text);
  }

  protected asList(): string[] {
    const v = this.value();
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  }

  protected labelOf(id: string): string {
    return [...this.sheetOptions(), ...this.textOptions()].find((o) => o.id === id)?.label ?? id;
  }

  protected emitText(event: Event): void {
    const text = (event.target as HTMLInputElement).value;
    this.valueChange.emit(text === '' ? undefined : text);
  }

  protected emitLines(event: Event): void {
    const lines = (event.target as HTMLTextAreaElement).value.split('\n').map((l) => l.trim()).filter((l) => l !== '');
    this.valueChange.emit(lines.length === 0 ? undefined : lines);
  }

  protected emitId(id: string): void {
    this.valueChange.emit(id === '' ? undefined : id);
  }

  protected addId(id: string): void {
    if (id !== '') {
      this.valueChange.emit([...this.asList(), id]);
    }
  }

  protected removeId(id: string): void {
    const rest = this.asList().filter((x) => x !== id);
    this.valueChange.emit(rest.length === 0 ? undefined : rest);
  }

  private emitIdentities(list: Identity[]): void {
    const cleaned = list.map((i) => {
      const nicknames = (i.nicknames ?? []).map((n) => clean(n));
      return clean({ ...i, nicknames: nicknames.length === 0 ? undefined : nicknames });
    });
    this.valueChange.emit(cleaned.length === 0 ? undefined : cleaned);
  }

  protected addIdentity(): void {
    // An identity with no text yet is kept as an empty object until the author types.
    this.valueChange.emit([...this.identities(), { firstName: '' }]);
  }

  protected removeIdentity(index: number): void {
    this.emitIdentities(this.identities().filter((_, i) => i !== index));
  }

  protected setIdentity(index: number, key: 'firstName' | 'lastName' | 'context', event: Event): void {
    const text = (event.target as HTMLInputElement).value;
    const list = this.identities().map((identity, i) => (i === index ? { ...identity, [key]: text } : identity));
    this.valueChange.emit(list.map((i) => ({ ...i, nicknames: i.nicknames })));
  }

  protected addNickname(index: number): void {
    const list = this.identities().map((identity, i) => (i === index ? { ...identity, nicknames: [...(identity.nicknames ?? []), { name: '' }] } : identity));
    this.valueChange.emit(list);
  }

  protected removeNickname(index: number, nick: number): void {
    const list = this.identities().map((identity, i) => (i === index ? { ...identity, nicknames: (identity.nicknames ?? []).filter((_, j) => j !== nick) } : identity));
    this.emitIdentities(list);
  }

  protected setNickname(index: number, nick: number, key: 'name' | 'context', event: Event): void {
    const text = (event.target as HTMLInputElement).value;
    const list = this.identities().map((identity, i) =>
      i === index ? { ...identity, nicknames: (identity.nicknames ?? []).map((n, j) => (j === nick ? { ...n, [key]: text } : n)) } : identity,
    );
    this.valueChange.emit(list);
  }
}
