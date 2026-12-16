import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ProjectState } from '../core/project/project-state';
import { ProjectSettingsForm } from './project-settings-form';

/** Entry page of a project (D61): overview and quick access. The opening report is shown, never blocking (D55). */
@Component({
  selector: 'wyon-project-home',
  imports: [RouterLink, TranslocoPipe, ProjectSettingsForm],
  template: `
    @if (project.project(); as p) {
      <section class="page" data-testid="project-home">
        <h1>{{ p.meta.title }}</h1>

        @if (showReport()) {
          <div class="banner warn" role="alert" data-testid="report-banner">
            <span class="grow">{{ 'home.report' | transloco: { count: project.problemCount() } }}</span>
            <a class="btn" routerLink="/consistency" data-testid="report-review">{{ 'home.report-review' | transloco }}</a>
            <button type="button" class="btn ghost" (click)="project.reportDismissed.set(true)" data-testid="report-dismiss">
              {{ 'home.report-dismiss' | transloco }}
            </button>
          </div>
        }

        <ul class="stats plain" data-testid="stats">
          <li><strong data-testid="stat-sheets">{{ report()?.sheets ?? 0 }}</strong> {{ 'home.sheets' | transloco }}</li>
          <li><strong data-testid="stat-texts">{{ report()?.texts ?? 0 }}</strong> {{ 'home.texts' | transloco }}</li>
          <li><strong data-testid="stat-notes">{{ project.inboxCount() }}</strong> {{ 'home.notes' | transloco }}</li>
        </ul>

        <h2>{{ 'home.settings' | transloco }}</h2>
        <wyon-project-settings-form />

        <h2>{{ 'home.shortcuts' | transloco }}</h2>
        <div class="row wrap">
          <a class="btn" routerLink="/inbox">{{ 'nav.inbox' | transloco }}</a>
          <a class="btn" routerLink="/bible">{{ 'nav.bible' | transloco }}</a>
          <a class="btn" routerLink="/bible/map">{{ 'bible.map' | transloco }}</a>
          <a class="btn" routerLink="/consistency">{{ 'nav.consistency' | transloco }}</a>
        </div>
      </section>
    }
  `,
})
export class ProjectHome {
  protected readonly project = inject(ProjectState);
  protected readonly report = this.project.report;
  protected readonly showReport = computed(() => this.project.problemCount() > 0 && !this.project.reportDismissed());
}
