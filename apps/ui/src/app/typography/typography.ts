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
import { LAYOUT_FIELDS, SPACE_KINDS, TEXT_FIELDS, blankProfile, duplicateProfile, getPath, setDialogueDash, setPath, type FieldSpec } from './profile-edit';
import { Button } from '../shared/ui/button';
import { Field } from '../shared/ui/field';
import { Checkbox } from '../shared/ui/checkbox';
import { Chip } from '../shared/ui/chip';
import { Card } from '../shared/ui/card';
import { Callout } from '../shared/ui/callout';
import { List } from '../shared/ui/list';
import { PageHeader } from '../shared/ui/page-header';
import { Empty } from '../shared/ui/empty';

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
  imports: [Empty, PageHeader, List, Callout, Card, Chip, Button, TranslocoPipe, NgTemplateOutlet, Select, Field, Checkbox],
  template: `
    <section class="page typography" data-testid="typography">
      <wyon-page-header [heading]="'nav.typography' | transloco" [hint]="'typo.hint' | transloco" />

      <div class="split">
        <div>
          <h2>{{ 'typo.profiles' | transloco }}</h2>
          <ul wyon-list variant="lines" data-testid="profile-list">
            @for (item of items(); track item.key) {
              <li [class.selected]="selectedKey() === item.key">
                <button type="button" wyon-button variant="ghost" left block (click)="select(item)" [attr.aria-current]="selectedKey() === item.key" data-testid="profile" [attr.data-key]="item.key">
                  <span>{{ item.profile.name }}</span>
                  <span class="muted small">{{ item.profile.language }} - {{ 'typo.source.' + item.origin | transloco }}</span>
                </button>
              </li>
            }
          </ul>
          <button type="button" wyon-button (click)="create()" data-testid="profile-new">{{ 'typo.new' | transloco }}</button>

          @if (project.isOpen()) {
            <h2>{{ 'typo.project' | transloco }}</h2>
            @if (projectProfile(); as pp) {
              <div wyon-card data-testid="project-profile">
                <p>
                  <strong data-testid="project-profile-name">{{ pp.profile.name }}</strong>
                  <span wyon-chip data-testid="project-embedded">{{ (pp.embedded ? 'typo.project-embedded' : 'typo.project-starter') | transloco }}</span>
                </p>
                @for (w of pp.warnings; track w) {
                  <p class="error small" data-testid="project-warning">{{ w }}</p>
                }
                <div class="row wrap">
                  <button type="button" wyon-button (click)="editProject()" data-testid="project-edit">{{ 'typo.project-edit' | transloco }}</button>
                  @if (pp.embedded) {
                    <button type="button" wyon-button variant="ghost" (click)="removeProjectCopy()" data-testid="project-remove">{{ 'typo.project-remove' | transloco }}</button>
                  }
                </div>
                <p class="muted small">{{ 'typo.project-hint' | transloco }}</p>
              </div>
            }
          }
        </div>

        <div>
          @if (draft(); as d) {
            <form wyon-card (submit)="$event.preventDefault()" (focusout)="autosave()" data-testid="profile-form">
              <h2>{{ title() }}</h2>
              @if (readOnly()) {
                <p wyon-callout data-testid="readonly-note">{{ 'typo.readonly' | transloco }}</p>
              }
              <div class="grid2">
                <label wyon-field [label]="'typo.name' | transloco">
                  <input type="text" [value]="d.name" [disabled]="readOnly()" (input)="setName($event)" data-testid="profile-name" />
                </label>
                <label wyon-field [label]="'typo.id' | transloco">
                  <input type="text" [value]="d.id" [disabled]="origin() !== 'new'" (input)="setId($event)" data-testid="profile-id" />
                </label>
                <div wyon-field [label]="'typo.language' | transloco">
                  <wyon-select [label]="'typo.language' | transloco" [options]="languageOptions()" [value]="d.language" [block]="true" [disabled]="readOnly()" (picked)="setLanguage($event)" testId="profile-language" />
                </div>
              </div>

              <h3>{{ 'typo.text-rules' | transloco }}</h3>
              <div class="grid2">
                @for (field of textFields; track field.labelKey) {
                  <ng-container [ngTemplateOutlet]="fieldTpl" [ngTemplateOutletContext]="{ field }" />
                }
                <label wyon-field [label]="'typo.dialogue-dash' | transloco">
                  <input type="text" [value]="d.text.dialogueDash?.char ?? ''" [disabled]="readOnly()" (input)="setDash($event, 'char')" data-testid="field-text.dialogueDash.char" />
                </label>
                <div wyon-field [label]="'typo.dialogue-space' | transloco">
                  <wyon-select [label]="'typo.dialogue-space' | transloco" [options]="spaceOptions()" [value]="d.text.dialogueDash?.spaceAfter ?? 'space'" [block]="true" [disabled]="readOnly() || !d.text.dialogueDash" (picked)="setDash($event, 'spaceAfter')" testId="field-text.dialogueDash.spaceAfter" />
                </div>
              </div>

              <h3>{{ 'typo.layout' | transloco }}</h3>
              <p class="muted small">{{ 'typo.layout-hint' | transloco }}</p>
              <div class="grid2">
                @for (field of layoutFields; track field.labelKey) {
                  <ng-container [ngTemplateOutlet]="fieldTpl" [ngTemplateOutletContext]="{ field }" />
                }
              </div>

              <div class="row wrap">
                <button type="button" wyon-button (click)="duplicate()" data-testid="profile-duplicate">{{ 'typo.duplicate' | transloco }}</button>
                @if (project.isOpen() && origin() !== 'project') {
                  <button type="button" wyon-button (click)="useInProject()" data-testid="profile-use">{{ 'typo.use-in-project' | transloco }}</button>
                }
                @if (origin() === 'global') {
                  <button type="button" wyon-button variant="ghost-danger" (click)="remove()" data-testid="profile-delete">{{ 'typo.delete' | transloco }}</button>
                }
              </div>
            </form>
          } @else {
            <p wyon-empty data-testid="typography-select">{{ 'typo.select' | transloco }}</p>
          }
        </div>
      </div>
    </section>

    <ng-template #fieldTpl let-field="field">
      @if (field.kind === 'space') {
        <div wyon-field [label]="field.labelKey | transloco">
          <wyon-select [label]="field.labelKey | transloco" [options]="spaceOptions()" [value]="$any(value(field)) ?? ''" [block]="true" [disabled]="readOnly()" (picked)="setSpace(field, $event)" [testId]="'field-' + field.path.join('.')" />
        </div>
      } @else {
        @if (field.kind === 'bool') {
          <wyon-checkbox stacked [checked]="value(field) === true" [disabled]="readOnly()" (checkedChange)="setBool(field, $event)" [testId]="'field-' + field.path.join('.')"><span>{{ field.labelKey | transloco }}</span></wyon-checkbox>
        } @else {
        <label wyon-field [label]="field.labelKey | transloco">
          @switch (field.kind) {
            @case ('number') {
              <input type="number" min="0" [value]="value(field)" [disabled]="readOnly()" (input)="setNumber(field, $event)" [attr.data-testid]="'field-' + field.path.join('.')" />
            }
            @default {
              <input type="text" [value]="value(field) ?? ''" [disabled]="readOnly()" (input)="setText(field, $event)" [attr.data-testid]="'field-' + field.path.join('.')" />
            }
          }
        </label>
        }
      }
    </ng-template>
  `,
})
export class Typography {
  protected readonly project = inject(ProjectState);
  protected readonly languages = inject(LanguageService);
  private readonly api = inject(WYON_API);
  private readonly notifier = inject(Notifier);
  private readonly transloco = inject(TranslocoService);

  protected readonly textFields = TEXT_FIELDS;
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
  protected readonly readOnly = computed(() => this.origin() === 'starter');
  protected readonly title = computed(() => {
    const key = { starter: 'typo.title-starter', global: 'typo.title-global', project: 'typo.title-project', new: 'typo.title-new' }[this.origin() ?? 'new'];
    return this.transloco.translate(key);
  });
  private dirty = false;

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

  protected setName(event: Event): void {
    const name = this.inputValue(event);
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
