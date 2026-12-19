import { Component, DestroyRef, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { LanguageService } from '../core/i18n/i18n';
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
import { FieldEditor } from './field-editor';
import { cleanFieldValue, sameValue } from './field-format';
import { LinksEditor } from './links-editor';
import { SheetAvatar } from './sheet-avatar';
import { TagsInput } from './tags-input';
import { Button } from '../shared/ui/button';

/**
 * Form of one sheet: common fields, the fields suggested by its type (all optional, D10), appearances and
 * links. Problems found by the consistency check are shown on the field they concern.
 */
const AUTOSAVE_MS = 1500;

/** Choice that stands for the default avatar (no colour set, no image). */
const AVATAR_DEFAULT = 'default';

@Component({
  selector: 'wyon-sheet-editor',
  imports: [Button, RouterLink, TranslocoPipe, FieldEditor, LinksEditor, SheetAvatar, TagsInput, StatusSelect, ColorSelect, Select, DeleteButton],
  template: `
    <section class="sheet-detail" data-testid="sheet-editor" (focusout)="flush()">
      @if (original(); as sheet) {
        <header class="detail-head">
        <div class="title-row">
          <div class="title-field" (click)="focusTitle($event, titleInput)">
            <input #titleInput type="text" class="title-input" [attr.aria-label]="'sheet.title' | transloco" [placeholder]="'sheet.untitled' | transloco" [value]="title()" (input)="title.set(value($event))" data-testid="title" />
            <svg class="nav-icon title-edit-icon" viewBox="0 0 24 24" aria-hidden="true" data-testid="title-edit-icon"><path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4" /></svg>
          </div>
          @if (!panel.visible()) {
            <a wyon-button icon routerLink="/bible/map" [title]="'bible.map' | transloco" [attr.aria-label]="'bible.map' | transloco" data-testid="to-map">
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="7" r="2.5" /><circle cx="18" cy="6" r="2.5" /><circle cx="12" cy="18" r="2.5" /><path d="M8 8l3 8M16.5 8l-3.5 8M8.5 7h7" /></svg>
            </a>
          }
          <button
            type="button"
            wyon-button icon variant="ghost-danger" class="danger-icon"
            [title]="'sheet.delete-named' | transloco: { title: sheetName() }"
            [attr.aria-label]="'sheet.delete-named' | transloco: { title: sheetName() }"
            aria-haspopup="dialog"
            [attr.aria-expanded]="confirmDelete()"
            (click)="openDeletePopover(deletePopover, $any($event.currentTarget))"
            data-testid="delete"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" /></svg>
          </button>
        </div>
        <div #deletePopover popover="auto" class="delete-popover" role="alertdialog" (toggle)="confirmDelete.set($any($event).newState === 'open')">
          <p class="delete-message">{{ 'sheet.delete-confirm' | transloco }}</p>
          <div class="delete-actions">
            <button type="button" wyon-button (click)="closeDeletePopover(deletePopover)">{{ 'common.cancel' | transloco }}</button>
            <button type="button" wyon-button variant="danger" (click)="remove()" data-testid="delete-confirm">{{ 'sheet.delete' | transloco }}</button>
          </div>
        </div>
        <div class="row wrap detail-bar">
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
          <ul class="plain banner warn column" role="alert" data-testid="sheet-problems">
            @for (p of sheetProblems(); track $index) {
              <li>{{ p.message }}</li>
            }
          </ul>
        }

        <div class="avatar-edit" role="group" [attr.aria-label]="'sheet.avatar' | transloco" data-testid="avatar-editor">
          <wyon-sheet-avatar [sheet]="avatarSheet()" />
          <wyon-color-select [options]="avatarColorOptions()" [label]="'sheet.avatar' | transloco" [value]="avatarColorValue()" (valueChange)="chooseAvatarColor($event)" testId="avatar-color" />
          <button type="button" wyon-button (click)="avatarFile.click()" data-testid="avatar-image-button">{{ (hasAvatarImage() ? 'sheet.avatar-image-replace' : 'sheet.avatar-image') | transloco }}</button>
          <input #avatarFile type="file" accept="image/*" hidden tabindex="-1" (change)="pickAvatarImage($event)" data-testid="avatar-file" />
          <button type="button" wyon-button variant="ghost" [disabled]="avatarSheet().avatar === undefined" (click)="clearAvatar()" data-testid="avatar-remove">{{ 'sheet.avatar-remove' | transloco }}</button>
        </div>

        <div class="grid2 meta">
          <div class="field">
            <span>{{ 'sheet.type-label' | transloco }}</span>
            <wyon-select [label]="'sheet.type-label' | transloco" [options]="typeOptions()" [value]="type()" [block]="true" (picked)="type.set($event)" testId="type" />
          </div>
          <div class="field">
            <span>{{ 'sheet.status' | transloco }}</span>
            <wyon-status-select [value]="status()" (valueChange)="status.set($event ?? '')" testId="status" />
          </div>
          <div class="field">
            <span>{{ 'sheet.tags' | transloco }}</span>
            <wyon-tags-input [tags]="tagList()" [suggestions]="allTags()" (tagsChange)="tags.set($event.join(', '))" />
          </div>
        </div>

        <div class="fields" data-testid="type-fields">
          @for (def of defs(); track def.name) {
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

        @if (extraFields().length) {
          <p class="muted small" data-testid="foreign-fields">
            {{ 'sheet.foreign-fields' | transloco: { fields: extraFields().join(', ') } }}
          </p>
        }

        <label class="field">
          <span>{{ 'sheet.notes' | transloco }}</span>
          <textarea rows="8" [value]="body()" (input)="body.set(value($event))" data-testid="body"></textarea>
        </label>

        <section [attr.aria-label]="'sheet.appearances' | transloco" data-testid="appearances">
          <h2>{{ 'sheet.appearances' | transloco }}</h2>
          <ul class="plain list">
            @for (a of appearances(); track a.text) {
              <li class="row deletable">
                <span class="grow">{{ textTitle(a.text) }}</span>
                <label class="small">
                  <input type="checkbox" [checked]="a.planned === true" (change)="togglePlanned(a.text)" data-testid="appearance-planned" />
                  {{ 'sheet.appearance-planned' | transloco }}
                </label>
                <wyon-delete-button [label]="'sheet.link-remove' | transloco" (pressed)="removeAppearance(a.text)" testId="appearance-remove" />
              </li>
            }
          </ul>
          <wyon-select [label]="'sheet.appearance-add' | transloco" [options]="freeTextOptions()" value="" [placeholder]="'sheet.appearance-add' | transloco" (picked)="addAppearance($event)" testId="appearance-add" />
        </section>

        <wyon-links-editor [sheetId]="sheet.id" />

        </div>
      } @else if (missing()) {
        <p class="muted" data-testid="sheet-missing">{{ 'sheet.missing' | transloco }}</p>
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
  private readonly language = inject(LanguageService);
  private readonly notifier = inject(Notifier);

  private readonly lang = toSignal(this.transloco.langChanges$);
  /** The known types, plus the stored one when it is not (it stays selectable as it is). */
  protected readonly typeOptions = computed<SelectOption[]>(() => {
    this.lang();
    const options = SHEET_TYPES.map((t) => ({ id: t, label: this.transloco.translate(`sheet.type.${t}`) }));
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
  protected readonly confirmDelete = signal(false);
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
        result[def.name] = this.transloco.translate('sheet.invalid-value', { reason });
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
    const pad = (n: number): string => String(n).padStart(2, '0');
    const params = { date: date.toLocaleDateString(this.language.active(), { dateStyle: 'medium' }), hour: pad(date.getHours()), minute: pad(date.getMinutes()) };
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
    return this.formatErrors()[name] ?? fromCheck?.message ?? null;
  }

  protected setField(name: string, value: unknown): void {
    this.fields.update((f) => ({ ...f, [name]: value }));
  }

  protected textTitle(id: string): string {
    return this.store.texts().find((t) => t.id === id)?.title || id;
  }

  /** A click beside the title text (the field only is as wide as its text) still edits the title, caret at the end. */
  protected focusTitle(event: MouseEvent, input: HTMLInputElement): void {
    if (event.target !== input) {
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
    }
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

  /** Opens the confirmation popover under the delete icon (top layer, so the header never clips it). */
  protected openDeletePopover(popover: HTMLElement, anchor: HTMLElement): void {
    const rect = anchor.getBoundingClientRect();
    popover.style.top = `${rect.bottom + 6}px`;
    popover.style.right = `${Math.max(8, window.innerWidth - rect.right)}px`;
    this.confirmDelete.set(true);
    if (typeof popover.showPopover === 'function' && !popover.matches(':popover-open')) {
      popover.showPopover();
    }
  }

  protected closeDeletePopover(popover: HTMLElement): void {
    this.confirmDelete.set(false);
    if (typeof popover.hidePopover === 'function' && popover.matches(':popover-open')) {
      popover.hidePopover();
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
    this.confirmDelete.set(false);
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
