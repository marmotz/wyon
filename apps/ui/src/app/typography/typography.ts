import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import type { ProfileEntry, ProjectProfile, SpaceKind, TypographyProfile } from '@wyon/core';
import { WYON_API } from '../core/api/wyon-api';
import { LanguageService } from '../core/i18n/i18n';
import { ProjectState } from '../core/project/project-state';
import { Notifier } from '../core/util/notifier';
import { Select, type SelectOption } from '../shared/ui/select';
import { DASH_FIELDS, LAYOUT_FIELDS, PUNCTUATION_FIELDS, QUOTE_FIELDS, SPACE_KINDS, blankProfile, duplicateProfile, getPath, setDialogueDash, setPath, type FieldSpec } from './profile-edit';
import { Button } from '../shared/ui/button';
import { Field } from '../shared/ui/field';
import { Checkbox } from '../shared/ui/checkbox';
import { Card } from '../shared/ui/card';
import { Callout } from '../shared/ui/callout';
import { List } from '../shared/ui/list';
import { PageHeader } from '../shared/ui/page-header';
import { Empty } from '../shared/ui/empty';
import { TitleField } from '../shared/ui/title-field';
import { ProfilePreview } from './profile-preview';

export type ProfileOrigin = 'starter' | 'global' | 'project' | 'new';

interface ListItem {
  readonly key: string;
  readonly origin: 'starter' | 'global';
  readonly profile: TypographyProfile;
}

/**
 * Typography and layout profiles (typography-profiles.md, D82): the profiles shared by every work (starting
 * profiles of the language packs and the author's own), a form to edit one, and the copy the open project carries
 * (T32). A starting profile is never changed: it is duplicated, then edited.
 */
@Component({
  selector: 'wyon-typography',
  imports: [Empty, PageHeader, List, Callout, Card, Button, TranslocoPipe, NgTemplateOutlet, Select, Field, Checkbox, TitleField, ProfilePreview],
  template: `
    <div class="bible-layout typography" data-testid="typography">
      <aside class="bible-list">
        <section class="sheet-list">
          <wyon-page-header [heading]="'nav.typography' | transloco" compact />
          <button type="button" wyon-button variant="primary" size="sm" (click)="create()" data-testid="profile-new">+ {{ 'typo.new' | transloco }}</button>
          <p class="muted small list-count">{{ 'typo.hint' | transloco }}</p>

          <div class="list-scroll" data-testid="profile-list">
            @if (project.isOpen() && projectProfile(); as pp) {
              <h2 class="group-title">{{ 'typo.project' | transloco }}</h2>
              <div wyon-card variant="plain" class="project-card" data-testid="project-profile">
                <button type="button" class="pick" (click)="editProject()" [attr.aria-current]="selectedKey() === 'project'" data-testid="project-edit">
                  <span class="mark" aria-hidden="true">{{ pp.profile.text.quotes.open }}</span>
                  <span class="names">
                    <strong data-testid="project-profile-name">{{ pp.profile.name }}</strong>
                    <span class="muted small" data-testid="project-embedded">{{ (pp.embedded ? 'typo.project-embedded' : 'typo.project-starter') | transloco }}</span>
                  </span>
                </button>
                @for (w of pp.warnings; track w) {
                  <p class="error small" data-testid="project-warning">{{ w }}</p>
                }
              </div>
              <p class="muted small list-count project-hint">{{ 'typo.project-hint' | transloco }}</p>
            }

            @for (group of groups(); track group.origin) {
              <h2 class="group-title">{{ 'typo.group.' + group.origin | transloco }}</h2>
              <ul wyon-list>
                @for (item of group.items; track item.key) {
                  <li class="sheet-row">
                    <button type="button" class="pick" (click)="select(item)" [attr.aria-current]="selectedKey() === item.key" data-testid="profile" [attr.data-key]="item.key">
                      <span class="mark" aria-hidden="true">{{ item.profile.text.quotes.open }}</span>
                      <span class="names">
                        <strong>{{ item.profile.name }}</strong>
                        <span class="muted small">{{ item.profile.language }}</span>
                      </span>
                    </button>
                  </li>
                }
              </ul>
            }
          </div>
        </section>
      </aside>

      <div class="bible-detail">
        @if (draft(); as d) {
          <form class="sheet-detail" (submit)="$event.preventDefault()" (focusout)="autosave()" data-testid="profile-form">
            <header class="detail-head">
              <div class="kind">{{ title() }}</div>
              <div class="title-row">
                <wyon-title-field [label]="'typo.name' | transloco" [value]="d.name" [readOnly]="readOnly()" (valueChange)="setName($event)" testId="profile-name" />
              </div>
              <div class="row wrap">
                @if (project.isOpen() && origin() !== 'project') {
                  <button type="button" wyon-button variant="primary" size="sm" (click)="useInProject()" data-testid="profile-use">{{ 'typo.use-in-project' | transloco }}</button>
                }
                <button type="button" wyon-button size="sm" (click)="duplicate()" data-testid="profile-duplicate">{{ 'typo.duplicate' | transloco }}</button>
                @if (origin() === 'project' && projectProfile()?.embedded) {
                  <button type="button" wyon-button variant="ghost" size="sm" (click)="removeProjectCopy()" data-testid="project-remove">{{ 'typo.project-remove' | transloco }}</button>
                }
                @if (origin() === 'global') {
                  <button type="button" wyon-button variant="ghost-danger" size="sm" (click)="remove()" data-testid="profile-delete">{{ 'typo.delete' | transloco }}</button>
                }
              </div>
            </header>

            <div class="detail-body">
              @if (readOnly()) {
                <p wyon-callout data-testid="readonly-note">{{ 'typo.readonly' | transloco }}</p>
              }

              <h3>{{ 'typo.preview' | transloco }}</h3>
              <wyon-profile-preview [profile]="d" />

              <div class="fields">
                <label wyon-field [label]="'typo.id' | transloco">
                  <input type="text" [value]="d.id" [disabled]="origin() !== 'new'" (input)="setId($event)" data-testid="profile-id" />
                </label>
                <div wyon-field [label]="'typo.language' | transloco">
                  <wyon-select [label]="'typo.language' | transloco" [options]="languageOptions()" [value]="d.language" [block]="true" [disabled]="readOnly()" (picked)="setLanguage($event)" testId="profile-language" />
                </div>
              </div>

              <h2>{{ 'typo.text-rules' | transloco }}</h2>
              <h3>{{ 'typo.quotes' | transloco }}</h3>
              <div class="fields">
                @for (field of quoteFields; track field.labelKey) {
                  <ng-container [ngTemplateOutlet]="fieldTpl" [ngTemplateOutletContext]="{ field }" />
                }
              </div>
              <h3>{{ 'typo.punctuation' | transloco }}</h3>
              <div class="fields">
                @for (field of punctuationFields; track field.labelKey) {
                  <ng-container [ngTemplateOutlet]="fieldTpl" [ngTemplateOutletContext]="{ field }" />
                }
              </div>
              <h3>{{ 'typo.dashes' | transloco }}</h3>
              <div class="fields">
                <label wyon-field [label]="'typo.dialogue-dash' | transloco">
                  <input type="text" [value]="d.text.dialogueDash?.char ?? ''" [disabled]="readOnly()" (input)="setDash($event, 'char')" data-testid="field-text.dialogueDash.char" />
                </label>
                <div wyon-field [label]="'typo.dialogue-space' | transloco">
                  <wyon-select [label]="'typo.dialogue-space' | transloco" [options]="spaceOptions()" [value]="d.text.dialogueDash?.spaceAfter ?? 'space'" [block]="true" [disabled]="readOnly() || !d.text.dialogueDash" (picked)="setDash($event, 'spaceAfter')" testId="field-text.dialogueDash.spaceAfter" />
                </div>
                @for (field of dashFields; track field.labelKey) {
                  <ng-container [ngTemplateOutlet]="fieldTpl" [ngTemplateOutletContext]="{ field }" />
                }
              </div>

              <h2>{{ 'typo.layout' | transloco }}</h2>
              <p class="muted small">{{ 'typo.layout-hint' | transloco }}</p>
              <div class="fields">
                @for (field of layoutFields; track field.labelKey) {
                  @if (field.kind !== 'bool') {
                    <ng-container [ngTemplateOutlet]="fieldTpl" [ngTemplateOutletContext]="{ field }" />
                  }
                }
              </div>
              <div wyon-card class="options">
                @for (field of layoutFields; track field.labelKey) {
                  @if (field.kind === 'bool') {
                    <wyon-checkbox row [checked]="value(field) === true" [disabled]="readOnly()" (checkedChange)="setBool(field, $event)" [testId]="'field-' + field.path.join('.')">{{ field.labelKey | transloco }}</wyon-checkbox>
                  }
                }
              </div>
            </div>
          </form>
        } @else {
          <p wyon-empty class="bible-pick" data-testid="typography-select">{{ 'typo.select' | transloco }}</p>
        }
      </div>
    </div>

    <ng-template #fieldTpl let-field="field">
      @if (field.kind === 'space') {
        <div wyon-field [label]="field.labelKey | transloco">
          <wyon-select [label]="field.labelKey | transloco" [options]="spaceOptions()" [value]="$any(value(field)) ?? ''" [block]="true" [disabled]="readOnly()" (picked)="setSpace(field, $event)" [testId]="'field-' + field.path.join('.')" />
        </div>
      } @else {
        <label wyon-field [label]="field.labelKey | transloco">
          @if (field.kind === 'number') {
            <input type="number" min="0" [value]="value(field)" [disabled]="readOnly()" (input)="setNumber(field, $event)" [attr.data-testid]="'field-' + field.path.join('.')" />
          } @else {
            <input type="text" [value]="value(field) ?? ''" [disabled]="readOnly()" (input)="setText(field, $event)" [attr.data-testid]="'field-' + field.path.join('.')" />
          }
        </label>
      }
    </ng-template>
  `,
  styles: `
    :host { display: block; height: 100%; }
    .pick { display: flex; align-items: center; gap: 0.7rem; flex: 1; min-width: 0; padding: 0; border: 0; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; }
    .pick::after { content: ''; position: absolute; inset: 0; border-radius: var(--radius); }
    .sheet-row:has([aria-current='true']) { background: var(--surface); box-shadow: var(--shadow); }
    .mark { flex: none; display: grid; place-items: center; width: 2rem; height: 2rem; border-radius: 50%; background: var(--accent-soft); color: var(--accent); font: 700 1.1rem Georgia, serif; }
    .names { display: flex; flex-direction: column; align-items: flex-start; min-width: 0; overflow-wrap: anywhere; }
    /* above the padding-less rule of a plain card */
    [wyon-card].project-card { position: relative; padding: 0.75rem 0.8rem; }
    .project-card:has([aria-current='true']) { border-color: var(--accent); box-shadow: var(--shadow); }
    .project-hint { margin-top: 0.6rem; }
    .fields [wyon-field] { margin-bottom: 0; }
    .options { display: flex; flex-direction: column; gap: 0.25rem; margin-top: 0.8rem; }
    h2 { margin-top: 2rem; }
    h2.group-title { margin: 1rem 0.4rem 0.3rem; letter-spacing: 0.1em; text-transform: uppercase; color: var(--muted); }
  `,
})
export class Typography {
  protected readonly project = inject(ProjectState);
  protected readonly languages = inject(LanguageService);
  private readonly api = inject(WYON_API);
  private readonly notifier = inject(Notifier);
  private readonly transloco = inject(TranslocoService);

  protected readonly quoteFields = QUOTE_FIELDS;
  protected readonly punctuationFields = PUNCTUATION_FIELDS;
  protected readonly dashFields = DASH_FIELDS;
  protected readonly layoutFields = LAYOUT_FIELDS;
  private readonly lang = toSignal(this.transloco.langChanges$);
  protected readonly spaceOptions = computed<SelectOption[]>(() => {
    this.lang();
    return SPACE_KINDS.map((k) => ({ id: k, label: this.transloco.translate(`typo.space.${k}`) }));
  });
  protected readonly languageOptions = computed<SelectOption[]>(() => this.languages.workPacks().map((p) => ({ id: p.code, label: p.name })));

  protected readonly entries = signal<readonly ProfileEntry[]>([]);
  protected readonly projectProfile = signal<ProjectProfile | null>(null);
  protected readonly draft = signal<TypographyProfile | null>(null);
  protected readonly origin = signal<ProfileOrigin | null>(null);
  protected readonly selectedKey = signal<string | null>(null);

  protected readonly items = computed<readonly ListItem[]>(() => this.entries().map((e) => ({ key: `${e.source}:${e.profile.id}`, origin: e.source, profile: e.profile })));
  /** The author's own profiles first, then the starting ones; an empty group is not shown. */
  protected readonly groups = computed(() =>
    (['global', 'starter'] as const).map((origin) => ({ origin, items: this.items().filter((i) => i.origin === origin) })).filter((g) => g.items.length > 0),
  );
  protected readonly readOnly = computed(() => this.origin() === 'starter');
  protected readonly title = computed(() => {
    const key = { starter: 'typo.title-starter', global: 'typo.title-global', project: 'typo.title-project', new: 'typo.title-new' }[this.origin() ?? 'new'];
    return this.transloco.translate(key);
  });
  private dirty = false;
  private preselected = false;

  constructor() {
    effect(() => {
      this.project.project();
      this.project.revision();
      untracked(() => void this.load());
    });
  }

  private async load(): Promise<void> {
    this.entries.set((await this.notifier.attempt(() => this.api.listProfiles())) ?? []);
    this.projectProfile.set(this.project.isOpen() ? ((await this.notifier.attempt(() => this.api.getProjectProfile())) ?? null) : null);
    // once, on arrival: the profile of the open project, unless the author already picked something
    if (!this.preselected && this.projectProfile()) {
      this.preselected = true;
      if (this.origin() === null) {
        this.editProject();
      }
    }
  }

  private takenIds(): Set<string> {
    return new Set(this.entries().filter((e) => e.source === 'global').map((e) => e.profile.id));
  }

  protected select(item: ListItem): void {
    this.origin.set(item.origin);
    this.selectedKey.set(item.key);
    this.draft.set(structuredClone(item.profile));
    this.dirty = false;
  }

  protected editProject(): void {
    const profile = this.projectProfile()?.profile;
    if (profile) {
      this.origin.set('project');
      this.selectedKey.set('project');
      this.draft.set(structuredClone(profile));
      this.dirty = false;
    }
  }

  protected create(): void {
    const language = this.projectProfile()?.profile.language ?? this.languages.workPacks()[0]?.code ?? 'fr';
    this.origin.set('new');
    this.selectedKey.set(null);
    this.draft.set(blankProfile(this.transloco.translate('typo.new-name'), language, this.takenIds()));
  }

  protected duplicate(): void {
    const d = this.draft();
    if (d) {
      this.origin.set('new');
      this.selectedKey.set(null);
      this.draft.set(duplicateProfile(d, this.transloco.translate('typo.copy-name', { name: d.name }), this.takenIds()));
    }
  }

  protected value(field: FieldSpec): unknown {
    const d = this.draft();
    return d ? getPath(d, field.path) : undefined;
  }

  private change(next: (d: TypographyProfile) => TypographyProfile): void {
    this.dirty = true;
    this.draft.update((d) => (d ? next(d) : d));
  }

  private inputValue(event: Event): string {
    return (event.target as HTMLInputElement | HTMLSelectElement).value;
  }

  protected setName(name: string): void {
    this.change((d) => ({ ...d, name }));
  }

  protected setId(event: Event): void {
    const id = this.inputValue(event);
    this.change((d) => ({ ...d, id }));
  }

  protected setLanguage(language: string): void {
    this.change((d) => ({ ...d, language }));
  }

  protected setText(field: FieldSpec, event: Event): void {
    const text = this.inputValue(event);
    this.change((d) => setPath(d, field.path, field.kind === 'nullable-text' && text === '' ? null : text));
  }

  protected setSpace(field: FieldSpec, text: string): void {
    this.change((d) => setPath(d, field.path, text));
  }

  protected setNumber(field: FieldSpec, event: Event): void {
    const n = Number(this.inputValue(event));
    if (Number.isFinite(n) && n >= 0) {
      this.change((d) => setPath(d, field.path, n));
    }
  }

  protected setBool(field: FieldSpec, on: boolean): void {
    this.change((d) => setPath(d, field.path, on));
  }

  protected setDash(event: Event | string, part: 'char' | 'spaceAfter'): void {
    const v = typeof event === 'string' ? event : this.inputValue(event);
    this.change((d) => setDialogueDash(d, part === 'char' ? { char: v } : { spaceAfter: v as SpaceKind }));
  }

  /** Saves when a field is left: edited profiles, and a new profile as soon as it exists on screen. */
  protected async autosave(): Promise<void> {
    if (this.dirty || this.origin() === 'new') {
      await this.save();
    }
  }

  protected async save(): Promise<void> {
    const d = this.draft();
    const origin = this.origin();
    if (!d || origin === null || origin === 'starter') {
      return;
    }
    this.dirty = false;
    if (origin === 'project') {
      const saved = await this.notifier.attempt(() => this.api.setProjectProfile(d));
      if (saved) {
        this.projectProfile.set(saved);
        if (this.draft()?.id === d.id) {
          this.draft.set(structuredClone(saved.profile));
        }
      }
      return;
    }
    const saved = await this.notifier.attempt(() => this.api.saveGlobalProfile(d));
    if (saved) {
      await this.load();
      if (this.draft()?.id === d.id) {
        this.origin.set('global');
        this.selectedKey.set(`global:${saved.id}`);
        this.draft.set(structuredClone(saved));
      }
    } else {
      this.dirty = true;
    }
  }

  protected async remove(): Promise<void> {
    const d = this.draft();
    if (d && this.origin() === 'global' && (await this.notifier.attempt(async () => (await this.api.deleteGlobalProfile(d.id), true)))) {
      this.draft.set(null);
      this.origin.set(null);
      this.selectedKey.set(null);
      await this.load();
    }
  }

  /** The project gets its own copy of the profile on screen (T32): later changes to the global profile do not move it. */
  protected async useInProject(): Promise<void> {
    const d = this.draft();
    if (!d) {
      return;
    }
    const saved = await this.notifier.attempt(() => this.api.setProjectProfile(d));
    if (saved) {
      this.projectProfile.set(saved);
      this.notifier.info('typo.used-in-project');
    }
  }

  protected async removeProjectCopy(): Promise<void> {
    const saved = await this.notifier.attempt(() => this.api.setProjectProfile(null));
    if (saved) {
      this.projectProfile.set(saved);
      if (this.origin() === 'project') {
        this.draft.set(null);
        this.origin.set(null);
        this.selectedKey.set(null);
      }
    }
  }
}
