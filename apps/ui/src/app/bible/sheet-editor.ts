import { Component, DestroyRef, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { formatTimestamp } from '../shared/ui/date-format';
import { toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  SHEET_FIELDS,
  SHEET_TYPES,
  fieldValueProblem,
  isSheetType,
  type Appearance,
  type Problem,
  type Sheet,
  type SheetPatch,
  type SheetSummary,
  type SheetType,
} from '@wyon/core';
import { CommandRegistry } from '../core/commands/command-registry';
import { ProjectState } from '../core/project/project-state';
import { ColorSelect } from '../shared/ui/color-select';
import { DeleteButton } from '../shared/ui/delete-button';
import { Select, type SelectOption } from '../shared/ui/select';
import { StatusSelect } from '../shared/ui/status-select';
import { Notifier } from '../core/util/notifier';
import { ARC_COLORS } from '../structure/arc-colors';
import { LastSheet } from './last-sheet';
import { SheetPanelService } from '../shell/panel/sheet-panel.service';
import { toAvatarPng } from './avatar-image';
import { BibleStore } from './bible-store';
import { fieldRows } from './field-rows';
import { SHEET_TYPE_ICONS } from './sheet-type-icons';
import { FieldEditor } from './field-editor';
import { cleanFieldValue, sameValue } from './field-format';
import { LinksEditor } from './links-editor';
import { SheetAvatar } from './sheet-avatar';
import { TagsInput } from './tags-input';
import { Button } from '../shared/ui/button';
import { Field } from '../shared/ui/field';
import { Checkbox } from '../shared/ui/checkbox';
import { Confirm } from '../shared/ui/confirm';
import { Callout } from '../shared/ui/callout';
import { List } from '../shared/ui/list';
import { Icon } from '../shared/ui/icon';
import { TitleField } from '../shared/ui/title-field';
import { Empty } from '../shared/ui/empty';
import { problemText, reasonText } from '../consistency/problem-text';

/**
 * Form of one sheet: common fields, the fields suggested by its type (all optional, D10), appearances and
 * links. Problems found by the consistency check are shown on the field they concern.
 */
const AUTOSAVE_MS = 1500;

/** Choice that stands for the default avatar (no colour set, no image). */
const AVATAR_DEFAULT = 'default';

@Component({
  selector: 'wyon-sheet-editor',
  imports: [TitleField, Empty, Icon, List, Callout, Confirm, Button, RouterLink, TranslocoPipe, FieldEditor, LinksEditor, SheetAvatar, TagsInput, StatusSelect, ColorSelect, Select, DeleteButton, Field, Checkbox],
  template: `
    <section class="sheet-detail" data-testid="sheet-editor" (focusout)="flush()">
      @if (original(); as sheet) {
        <header class="detail-head">
        <div class="title-row">
          <wyon-title-field [label]="'sheet.title' | transloco" [placeholder]="'sheet.untitled' | transloco" [value]="title()" (valueChange)="title.set($event)" testId="title" />
          @if (!panel.visible()) {
            <a wyon-button icon routerLink="/bible/map" [title]="'bible.map' | transloco" [attr.aria-label]="'bible.map' | transloco" data-testid="to-map">
              <svg wyon-icon name="graph"></svg>
            </a>
          }
          <wyon-delete-button
            testId="delete"
            popup="dialog"
            [label]="'sheet.delete-named' | transloco: { title: sheetName() }"
            [expanded]="confirmDelete.isOpen()"
            (pressed)="confirmDelete.open($event)"
          />
        </div>
        <wyon-confirm #confirmDelete testId="delete-confirm" [message]="'sheet.delete-confirm' | transloco" [confirmLabel]="'sheet.delete' | transloco" (confirmed)="remove()" />
        <div class="row wrap detail-bar">
          @if (typeIcon(); as icon) {
            <svg wyon-icon class="kind-icon" [d]="icon"></svg>
          }
          <span class="kind grow">{{ knownType() ? ('sheet.type.' + type() | transloco) : type() }}</span>
          <span class="muted small save-state" aria-live="polite" data-testid="save-state">
            @if (saving()) {
              {{ 'sheet.saving' | transloco }}
            } @else if (dirty()) {
              <span data-testid="dirty">{{ 'sheet.unsaved' | transloco }}</span>
            } @else {
              @if (savedAt(); as at) {
                <time [attr.datetime]="at.iso" data-testid="saved-at">{{ 'sheet.saved-at' | transloco: at.params }}</time>
              } @else {
                {{ 'sheet.saved' | transloco }}
              }
            }
          </span>
        </div>

        </header>
        <div class="detail-body">

        @if (sheetProblems().length) {
          <div wyon-callout variant="warn" class="column" role="alert" data-testid="sheet-problems">
            @for (p of sheetProblems(); track $index) {
              <div>{{ problemMessage(p) }}</div>
            }
          </div>
        }

        <div class="avatar-edit" role="group" [attr.aria-label]="'sheet.avatar' | transloco" data-testid="avatar-editor">
          <wyon-sheet-avatar [sheet]="avatarSheet()" />
          <wyon-color-select [options]="avatarColorOptions()" [label]="'sheet.avatar' | transloco" [value]="avatarColorValue()" (valueChange)="chooseAvatarColor($event)" testId="avatar-color" />
          <button type="button" wyon-button (click)="avatarFile.click()" data-testid="avatar-image-button">{{ (hasAvatarImage() ? 'sheet.avatar-image-replace' : 'sheet.avatar-image') | transloco }}</button>
          <input #avatarFile type="file" accept="image/*" hidden tabindex="-1" (change)="pickAvatarImage($event)" data-testid="avatar-file" />
          <button type="button" wyon-button variant="ghost" [disabled]="avatarSheet().avatar === undefined" (click)="clearAvatar()" data-testid="avatar-remove">{{ 'sheet.avatar-remove' | transloco }}</button>
        </div>

        <div class="grid2 meta">
          <div wyon-field [label]="'sheet.type-label' | transloco">
            <wyon-select [label]="'sheet.type-label' | transloco" [options]="typeOptions()" [value]="type()" [block]="true" (picked)="type.set($event)" testId="type" />
          </div>
          <div wyon-field [label]="'sheet.status' | transloco">
            <wyon-status-select [value]="status()" (valueChange)="status.set($event ?? '')" testId="status" />
          </div>
          <div wyon-field [label]="'sheet.tags' | transloco">
            <wyon-tags-input [tags]="tagList()" [suggestions]="allTags()" (tagsChange)="tags.set($event.join(', '))" />
          </div>
        </div>

        <div class="fields" data-testid="type-fields">
          @for (row of rows(); track $index) {
            <div class="field-row" [class.auto]="row.auto" [style.--cols]="row.fields.length" data-testid="field-row">
              @for (def of row.fields; track def.name) {
                <wyon-field-editor
                  [def]="def"
                  [value]="fields()[def.name]"
                  [sheets]="store.sheets()"
                  [texts]="store.texts()"
                  [selfId]="sheet.id"
                  [problem]="problemOf(def.name)"
                  (valueChange)="setField(def.name, $event)"
                />
              }
            </div>
          }
        </div>

        @if (extraFields().length) {
          <p class="muted small" data-testid="foreign-fields">
            {{ 'sheet.foreign-fields' | transloco: { fields: extraFields().join(', ') } }}
          </p>
        }

        <label wyon-field [label]="'sheet.notes' | transloco">
          <textarea rows="8" [value]="body()" (input)="body.set(value($event))" data-testid="body"></textarea>
        </label>

        <section [attr.aria-label]="'sheet.appearances' | transloco" data-testid="appearances">
          <h2>{{ 'sheet.appearances' | transloco }}</h2>
          <ul wyon-list variant="lines">
            @for (a of appearances(); track a.text) {
              <li class="row deletable">
                <span class="grow">{{ textTitle(a.text) }}</span>
                <wyon-checkbox small [checked]="a.planned === true" (checkedChange)="togglePlanned(a.text)" testId="appearance-planned">{{ 'sheet.appearance-planned' | transloco }}</wyon-checkbox>
                <wyon-delete-button [label]="'sheet.link-remove' | transloco" (pressed)="removeAppearance(a.text)" testId="appearance-remove" />
              </li>
            }
          </ul>
          <wyon-select [label]="'sheet.appearance-add' | transloco" [options]="freeTextOptions()" value="" [placeholder]="'sheet.appearance-add' | transloco" (picked)="addAppearance($event)" testId="appearance-add" />
        </section>

        <wyon-links-editor [sheetId]="sheet.id" />

        </div>
      } @else if (missing()) {
        <p wyon-empty data-testid="sheet-missing">{{ 'sheet.missing' | transloco }}</p>
        <a routerLink="/bible">{{ 'nav.bible' | transloco }}</a>
      }
    </section>
  `,
})
export class SheetEditor {
  /** Route parameter `:id`. */
  readonly id = input.required<string>();

  protected readonly store = inject(BibleStore);
  protected readonly panel = inject(SheetPanelService);
  private readonly lastSheet = inject(LastSheet);
  private readonly project = inject(ProjectState);
  private readonly registry = inject(CommandRegistry);
  private readonly transloco = inject(TranslocoService);
  private readonly router = inject(Router);
  private readonly notifier = inject(Notifier);

  private readonly lang = toSignal(this.transloco.langChanges$);
  /** The known types, plus the stored one when it is not (it stays selectable as it is). */
  protected readonly typeOptions = computed<SelectOption[]>(() => {
    this.lang();
    const options = SHEET_TYPES.map((t) => ({ id: t, label: this.transloco.translate(`sheet.type.${t}`), icon: SHEET_TYPE_ICONS[t] }));
    return this.knownType() ? options : [...options, { id: this.type(), label: this.type() }];
  });
  protected readonly hasAvatarImage = computed(() => {
    const avatar = this.avatarSheet().avatar;
    return avatar !== undefined && 'image' in avatar;
  });
  /** The avatar is either a colour or an image: with an image there is no colour yet, so the placeholder is offered until one is chosen. */
  protected readonly avatarColorValue = computed(() => (this.hasAvatarImage() ? '' : (this.avatarColor() ?? AVATAR_DEFAULT)));
  protected readonly avatarColorOptions = computed<SelectOption[]>(() => [
    ...(this.hasAvatarImage() ? [{ id: '', label: this.transloco.translate('sheet.avatar-choose-color') }] : []),
    { id: AVATAR_DEFAULT, label: this.transloco.translate('sheet.avatar-default'), swatch: 'var(--accent-soft)' },
    ...ARC_COLORS.map((c) => ({ id: c, label: this.transloco.translate(`sheet.avatar-color.${c.slice(1)}`), swatch: c })),
  ]);
  protected readonly original = signal<Sheet | null>(null);
  protected readonly missing = signal(false);
  protected readonly saving = signal(false);
  private timer: ReturnType<typeof setTimeout> | undefined;

  protected readonly title = signal('');
  protected readonly type = signal<string>('idea');
  protected readonly status = signal('');
  protected readonly tags = signal('');
  protected readonly body = signal('');
  protected readonly fields = signal<Readonly<Record<string, unknown>>>({});
  protected readonly appearances = signal<readonly Appearance[]>([]);

  /** Title shown in the delete help: the title being typed, else the untitled placeholder. */
  protected readonly sheetName = computed(() => this.title().trim() || this.transloco.translate('sheet.untitled'));
  protected readonly knownType = computed(() => isSheetType(this.type()));
  protected readonly defs = computed(() => {
    const type = this.type();
    return isSheetType(type) ? SHEET_FIELDS[type] : [];
  });
  protected readonly rows = computed(() => {
    const type = this.type();
    return isSheetType(type) ? fieldRows(type) : [];
  });
  protected readonly typeIcon = computed(() => {
    const type = this.type();
    return isSheetType(type) ? SHEET_TYPE_ICONS[type] : null;
  });
  /** The sheet as the list sees it: the avatar changes at once, outside the draft. */
  protected readonly avatarSheet = computed<Pick<SheetSummary, 'id' | 'title' | 'avatar'>>(() => {
    const id = this.id();
    const listed = this.store.sheets().find((s) => s.id === id);
    return listed ?? { id, title: this.title(), ...(this.original()?.avatar ? { avatar: this.original()!.avatar } : {}) };
  });
  protected readonly avatarColor = computed(() => {
    const avatar = this.avatarSheet().avatar;
    return avatar && 'color' in avatar ? avatar.color : null;
  });
  protected readonly extraFields = computed(() => Object.keys(this.original()?.extra ?? {}));
  protected readonly freeTextOptions = computed<SelectOption[]>(() => {
    const used = new Set(this.appearances().map((a) => a.text));
    return this.store.texts().filter((t) => !used.has(t.id)).map((t) => ({ id: t.id, label: t.title || t.id }));
  });

  /** Problems of the consistency check that concern this sheet. */
  protected readonly sheetProblems = computed<readonly Problem[]>(() =>
    (this.project.report()?.problems ?? []).filter((p) => p.entityId === this.id()),
  );

  /** Format errors of what the author typed, by field name. */
  private readonly formatErrors = computed(() => {
    const result: Record<string, string> = {};
    for (const def of this.defs()) {
      const value = cleanFieldValue(def, this.fields()[def.name]);
      const reason = value === undefined ? null : fieldValueProblem(def, value);
      if (reason !== null) {
        result[def.name] = this.transloco.translate('sheet.invalid-value', { reason: reasonText(reason, this.transloco) });
      }
    }
    return result;
  });
  protected readonly hasErrors = computed(() => Object.keys(this.formatErrors()).length > 0);

  protected readonly patch = computed<SheetPatch | null>(() => this.buildPatch());
  protected readonly dirty = computed(() => this.patch() !== null);

  /** When the file was last saved, in the interface language; null when the store does not know it. */
  protected readonly savedAt = computed(() => {
    const iso = this.original()?.updatedAt;
    const date = iso === undefined ? null : new Date(iso);
    if (iso === undefined || date === null || Number.isNaN(date.getTime())) return null;
    this.lang(); // recomputed when the language changes
    const params = { date: formatTimestamp(iso, this.transloco) };
    return { iso, params };
  });

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() => void this.load(id));
    });
    // Autosave: a pause in typing saves; leaving a field (focusout) and leaving the screen save at once.
    effect(() => {
      const pending = this.patch() !== null && !this.hasErrors();
      untracked(() => {
        clearTimeout(this.timer);
        if (pending) {
          this.timer = setTimeout(() => void this.save(), AUTOSAVE_MS);
        }
      });
    });
    // Another editor of the same sheet (the panel, the page) saved: follow it unless this one has pending edits.
    effect(() => {
      const cached = this.store.details()[this.id()];
      untracked(() => {
        if (cached && cached !== this.original() && !this.dirty()) {
          this.adopt(cached);
        }
      });
    });
    const dispose = this.registry.register({
      id: 'sheet.save',
      labelKey: 'cmd.sheet.save',
      groupKey: 'cmd.group.bible',
      shortcut: 'Mod+S',
      enabled: () => this.dirty() && !this.hasErrors(),
      run: () => this.save(),
    });
    inject(DestroyRef).onDestroy(() => {
      dispose();
      clearTimeout(this.timer);
      void this.save();
    });
  }

  /** Saves now what is pending (field left, screen left, Mod+S). */
  protected flush(): void {
    clearTimeout(this.timer);
    void this.save();
  }

  protected value(event: Event): string {
    return (event.target as HTMLInputElement | HTMLSelectElement).value;
  }

  /** Message for a field: the check's problem if any, else a format error of the current draft. */
  protected problemOf(name: string): string | null {
    const fromCheck = this.sheetProblems().find((p) => p.field === name);
    return this.formatErrors()[name] ?? (fromCheck ? this.problemMessage(fromCheck) : null);
  }

  protected problemMessage(problem: Problem): string {
    return problemText(problem, this.transloco, { subject: false });
  }

  protected setField(name: string, value: unknown): void {
    this.fields.update((f) => ({ ...f, [name]: value }));
  }

  protected textTitle(id: string): string {
    return this.store.texts().find((t) => t.id === id)?.title || id;
  }

  protected async chooseAvatarColor(color: string): Promise<void> {
    if (color === '') {
      return;
    }
    if (color === AVATAR_DEFAULT) {
      await this.clearAvatar();
    } else {
      await this.store.setAvatar(this.id(), { color });
    }
  }

  protected async clearAvatar(): Promise<void> {
    if (this.avatarSheet().avatar !== undefined) {
      await this.store.setAvatar(this.id(), null);
    }
  }

  /** Imports the chosen image as a thumbnail; an unreadable file only raises a notice. */
  protected async pickAvatarImage(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) {
      return;
    }
    let image: Uint8Array;
    try {
      image = await toAvatarPng(file);
    } catch {
      this.notifier.info('sheet.avatar-error');
      return;
    }
    await this.store.setAvatar(this.id(), { image });
  }

  protected addAppearance(text: string): void {
    if (text !== '') {
      this.appearances.update((list) => [...list, { text, planned: true }]);
    }
  }

  protected removeAppearance(text: string): void {
    this.appearances.update((list) => list.filter((a) => a.text !== text));
  }

  protected togglePlanned(text: string): void {
    this.appearances.update((list) => list.map((a) => (a.text === text ? (a.planned ? { text } : { text, planned: true }) : a)));
  }

  async save(): Promise<void> {
    clearTimeout(this.timer);
    const patch = this.patch();
    if (patch === null || this.hasErrors() || this.saving()) {
      return;
    }
    const id = this.id();
    this.saving.set(true);
    try {
      const sheet = await this.store.update(id, patch);
      if (sheet && this.id() === id) {
        this.adopt(sheet);
      }
      if (sheet) {
        await this.project.recheck();
      }
    } finally {
      this.saving.set(false);
    }
  }

  protected async remove(): Promise<void> {
    if (await this.store.remove(this.id())) {
      await this.project.recheck();
      await this.router.navigateByUrl('/bible');
    }
  }

  private async load(id: string): Promise<void> {
    this.original.set(null);
    this.missing.set(false);
    if (!this.store.loaded()) {
      await this.store.load();
    }
    const sheet = await this.store.detail(id);
    if (this.id() !== id) {
      return;
    }
    if (sheet) {
      this.adopt(sheet);
    } else {
      this.missing.set(true);
    }
  }

  private adopt(sheet: Sheet): void {
    this.original.set(sheet);
    this.lastSheet.set(sheet.id);
    void this.panel.showForSheet(sheet.id);
    this.title.set(sheet.title);
    this.type.set(sheet.type);
    this.status.set(sheet.status ?? '');
    this.tags.set(sheet.tags.join(', '));
    this.body.set(sheet.body);
    this.fields.set({ ...sheet.fields });
    this.appearances.set(sheet.appearances);
  }

  protected readonly allTags = computed(() => [...new Set(this.store.sheets().flatMap((t) => t.tags))].sort());

  protected tagList(): string[] {
    return this.tags().split(',').map((t) => t.trim()).filter((t) => t !== '');
  }

  /** What changed since the sheet was read; null when nothing did. */
  private buildPatch(): SheetPatch | null {
    const o = this.original();
    if (!o) {
      return null;
    }
    const patch: { -readonly [K in keyof SheetPatch]: SheetPatch[K] } = {};
    if (this.title() !== o.title) patch.title = this.title();
    if (this.type() !== o.type && isSheetType(this.type())) patch.type = this.type() as SheetType;
    if (this.status() !== (o.status ?? '')) patch.status = this.status() === '' ? null : this.status();
    if (!sameValue(this.tagList(), o.tags)) patch.tags = this.tagList();
    if (this.body() !== o.body) patch.body = this.body();
    if (!sameValue(this.appearances(), o.appearances)) patch.appearances = this.appearances();
    const fields: Record<string, unknown> = {};
    for (const def of this.defs()) {
      const draft = cleanFieldValue(def, this.fields()[def.name]);
      if (!sameValue(draft, o.fields[def.name])) {
        fields[def.name] = draft ?? null;
      }
    }
    if (Object.keys(fields).length > 0) patch.fields = fields;
    return Object.keys(patch).length === 0 ? null : patch;
  }
}
