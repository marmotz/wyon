import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { FOOTNOTE_PLACEMENTS, type FootnotePlacement, type ProjectSettings } from '@wyon/core';
import { WYON_API } from '../core/api/wyon-api';
import { LanguageService } from '../core/i18n/i18n';
import { ProjectState } from '../core/project/project-state';
import { Notifier } from '../core/util/notifier';
import { Select, type SelectOption } from '../shared/ui/select';

/** Settings of the open project (title, work language, footnotes, author), edited from the project home. */
@Component({
  selector: 'wyon-project-settings-form',
  imports: [TranslocoPipe, Select],
  template: `
    @if (project.project(); as p) {
      @if (settings(); as ps) {
        <div class="settings-rows" data-testid="project-settings">
          <div class="settings-row">
            <label class="field wide">
              <span>{{ 'settings.project-title' | transloco }}</span>
              <input type="text" [value]="ps.title" (change)="setTitle($event)" data-testid="project-title" />
            </label>
          </div>
          <div class="settings-row">
            <label class="field two-thirds">
              <span>{{ 'settings.author' | transloco }}</span>
              <input type="text" [value]="ps.author ?? ''" (change)="setAuthor($event)" data-testid="author" />
            </label>
            <div class="field third">
              <span>{{ 'settings.work-language' | transloco }}</span>
              <wyon-select [label]="'settings.work-language' | transloco" [options]="languageOptions()" [value]="ps.language" [block]="true" (picked)="setWorkLanguage($event)" testId="work-language" />
            </div>
          </div>
          <div class="settings-row">
            <div class="field">
              <span>{{ 'settings.footnotes' | transloco }}</span>
              <wyon-select [label]="'settings.footnotes' | transloco" [options]="placementOptions()" [value]="ps.footnotes" [block]="true" (picked)="setFootnotes($event)" testId="footnotes" />
            </div>
            <p class="muted small folder" data-testid="project-folder">{{ p.folder }}</p>
          </div>
        </div>
      }
    }
  `,
  styles: `
    .settings-row { display: flex; flex-wrap: wrap; gap: 1rem; }
    .settings-row .field { flex: 0 1 16.25rem; }
    .settings-row .field.wide { flex: 1 1 100%; }
    .settings-row .field.two-thirds { flex: 2 1 0; }
    .settings-row .field.third { flex: 1 1 0; }
    .settings-row .folder { margin: 0 0 0.5rem auto; align-self: flex-end; text-align: right; overflow-wrap: anywhere; }
  `,
})
export class ProjectSettingsForm {
  protected readonly project = inject(ProjectState);
  protected readonly languages = inject(LanguageService);
  private readonly api = inject(WYON_API);
  private readonly notifier = inject(Notifier);

  private readonly transloco = inject(TranslocoService);

  protected readonly languageOptions = computed<SelectOption[]>(() => this.languages.workPacks().map((pack) => ({ id: pack.code, label: pack.name })));
  private readonly lang = toSignal(this.transloco.langChanges$);
  protected readonly placementOptions = computed<SelectOption[]>(() => {
    this.lang();
    return FOOTNOTE_PLACEMENTS.map((f) => ({ id: f, label: this.transloco.translate(`settings.footnotes.${f}`) }));
  });
  protected readonly settings = signal<ProjectSettings | null>(null);

  constructor() {
    effect(() => {
      if (this.project.project()) {
        untracked(() => void this.load());
      } else {
        untracked(() => this.settings.set(null));
      }
    });
  }

  private async load(): Promise<void> {
    this.settings.set((await this.notifier.attempt(() => this.api.getProjectSettings())) ?? null);
  }

  private value(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  private async patch(patch: Parameters<typeof this.api.updateProjectSettings>[0]): Promise<void> {
    const next = await this.notifier.attempt(() => this.api.updateProjectSettings(patch));
    if (next) {
      this.settings.set(next);
    }
  }

  protected async setTitle(event: Event): Promise<void> {
    const title = this.value(event).trim();
    if (title === '') {
      // The [value] binding is unchanged by a reload, so the field is reset by hand.
      (event.target as HTMLInputElement).value = this.settings()?.title ?? '';
      await this.load();
      return;
    }
    if (await this.notifier.attempt(() => this.api.updateMeta({ title }))) {
      this.project.applyTitle(title);
      await this.load();
      await this.project.refreshRecent();
    }
  }

  protected setWorkLanguage(language: string): Promise<void> {
    return this.patch({ language });
  }

  protected setFootnotes(placement: string): Promise<void> {
    return this.patch({ footnotes: placement as FootnotePlacement });
  }

  protected setAuthor(event: Event): Promise<void> {
    const author = this.value(event).trim();
    return this.patch({ author: author === '' ? null : author });
  }
}
