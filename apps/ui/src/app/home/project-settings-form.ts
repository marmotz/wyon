import { Component, effect, inject, signal, untracked } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { FOOTNOTE_PLACEMENTS, type FootnotePlacement, type ProjectSettings } from '@wyon/core';
import { WYON_API } from '../core/api/wyon-api';
import { LanguageService } from '../core/i18n/i18n';
import { ProjectState } from '../core/project/project-state';
import { Notifier } from '../core/util/notifier';

/** Settings of the open project (title, work language, footnotes, author), edited from the project home. */
@Component({
  selector: 'wyon-project-settings-form',
  imports: [TranslocoPipe],
  template: `
    @if (project.project(); as p) {
      @if (settings(); as ps) {
        <div class="grid2" data-testid="project-settings">
          <label class="field">
            <span>{{ 'settings.project-title' | transloco }}</span>
            <input type="text" [value]="ps.title" (change)="setTitle($event)" data-testid="project-title" />
          </label>
          <label class="field">
            <span>{{ 'settings.work-language' | transloco }}</span>
            <select (change)="setWorkLanguage($event)" data-testid="work-language">
              @for (pack of languages.workPacks(); track pack.code) {
                <option [value]="pack.code" [selected]="pack.code === ps.language">{{ pack.name }}</option>
              }
            </select>
          </label>
          <label class="field">
            <span>{{ 'settings.footnotes' | transloco }}</span>
            <select (change)="setFootnotes($event)" data-testid="footnotes">
              @for (f of placements; track f) {
                <option [value]="f" [selected]="f === ps.footnotes">{{ 'settings.footnotes.' + f | transloco }}</option>
              }
            </select>
          </label>
          <label class="field">
            <span>{{ 'settings.author' | transloco }}</span>
            <input type="text" [value]="ps.author ?? ''" (change)="setAuthor($event)" data-testid="author" />
          </label>
        </div>
        <p class="muted small">{{ p.folder }}</p>
      }
    }
  `,
})
export class ProjectSettingsForm {
  protected readonly project = inject(ProjectState);
  protected readonly languages = inject(LanguageService);
  private readonly api = inject(WYON_API);
  private readonly notifier = inject(Notifier);

  protected readonly placements = FOOTNOTE_PLACEMENTS;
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
    return (event.target as HTMLInputElement | HTMLSelectElement).value;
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

  protected setWorkLanguage(event: Event): Promise<void> {
    return this.patch({ language: this.value(event) });
  }

  protected setFootnotes(event: Event): Promise<void> {
    return this.patch({ footnotes: this.value(event) as FootnotePlacement });
  }

  protected setAuthor(event: Event): Promise<void> {
    const author = this.value(event).trim();
    return this.patch({ author: author === '' ? null : author });
  }
}
