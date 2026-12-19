import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ProjectState } from '../core/project/project-state';
import { NAV_ICONS } from '../shell/nav-icons';
import { ProjectSettingsForm } from './project-settings-form';
import { StatusEditor } from './status-editor';
import { Button } from '../shared/ui/button';

/** Entry page of a project (D61): overview and quick access. The opening report is shown, never blocking (D55). */
@Component({
  selector: 'wyon-project-home',
  imports: [Button, RouterLink, TranslocoPipe, ProjectSettingsForm, StatusEditor],
  template: `
    @if (project.project(); as p) {
      <section class="page" data-testid="project-home">
        <h1>{{ p.meta.title }}</h1>

        @if (showReport()) {
          <div class="banner warn" role="alert" data-testid="report-banner">
            <span class="grow">{{ 'home.report' | transloco: { count: project.problemCount() } }}</span>
            <a wyon-button routerLink="/consistency" data-testid="report-review">{{ 'home.report-review' | transloco }}</a>
            <button type="button" wyon-button variant="ghost" (click)="project.reportDismissed.set(true)" data-testid="report-dismiss">
              {{ 'home.report-dismiss' | transloco }}
            </button>
          </div>
        }

        <ul class="stats plain" data-testid="stats">
          <li><strong data-testid="stat-sheets">{{ report()?.sheets ?? 0 }}</strong> {{ 'home.sheets' | transloco: { count: report()?.sheets ?? 0 } }}</li>
          <li><strong data-testid="stat-texts">{{ report()?.texts ?? 0 }}</strong> {{ 'home.texts' | transloco: { count: report()?.texts ?? 0 } }}</li>
        </ul>

        <h2 class="shortcuts-title" data-testid="shortcuts-title">{{ 'home.shortcuts' | transloco }}</h2>
        <div class="shortcut-cards" data-testid="shortcuts">
          @for (s of shortcuts; track s.link) {
            <a class="shortcut-card" [routerLink]="s.link" [attr.data-testid]="'shortcut-' + s.icon">
              <svg class="nav-icon" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="icons[s.icon]" /></svg>
              <span>{{ s.label | transloco }}</span>
            </a>
          }
        </div>

        <details class="home-settings" data-testid="home-settings">
          <summary data-testid="home-settings-toggle">
            <span>{{ 'home.settings' | transloco }}</span>
            <svg class="nav-icon" viewBox="0 0 24 24" aria-hidden="true" data-testid="home-settings-icon"><path [attr.d]="icons['settings']" /></svg>
          </summary>
          <wyon-project-settings-form />
          <wyon-status-editor />
        </details>
      </section>
    }
  `,
  styles: `
    /* Pin the settings block to the bottom of the page, even when the content is short. */
    .page { display: flex; flex-direction: column; min-height: 100%; box-sizing: border-box; }
    h1, .shortcuts-title { text-align: center; }
    .stats { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.75rem; }
    .stats li { display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; padding: 1rem; background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); }
    .shortcut-cards { display: flex; flex-direction: column; gap: 0.75rem; width: 50%; margin-inline: auto; }
    .shortcut-card { display: flex; align-items: center; gap: 0.75rem; min-height: 6.8rem; box-sizing: border-box; padding: 1rem 1.25rem; background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); color: var(--text); font-weight: 600; text-decoration: none; }
    .shortcut-card:hover { border-color: var(--accent); color: var(--accent); }
    .shortcut-card .nav-icon { width: 2.8rem; height: 2.8rem; }
    .home-settings { margin-top: auto; padding-top: 2rem; }
    .home-settings > summary .nav-icon { width: 1.3rem; height: 1.3rem; margin-left: 0.5rem; vertical-align: -0.2em; }
    .home-settings > summary { display: list-item; cursor: pointer; font-size: 1.2rem; font-weight: 600; margin-bottom: 0.75rem; }
  `,
})
export class ProjectHome {
  protected readonly icons = NAV_ICONS;
  protected readonly shortcuts = [
    { link: '/bible', icon: 'bible', label: 'nav.bible' },
    { link: '/bible/map', icon: 'map', label: 'bible.map' },
    { link: '/consistency', icon: 'consistency', label: 'nav.consistency' },
  ];
  protected readonly project = inject(ProjectState);
  protected readonly report = this.project.report;
  protected readonly showReport = computed(() => this.project.problemCount() > 0 && !this.project.reportDismissed());
}
