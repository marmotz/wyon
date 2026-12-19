import { DatePipe } from '@angular/common';
import { Component, computed, inject, type OnInit, signal } from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { LanguageService } from '../core/i18n/i18n';
import { ProjectState } from '../core/project/project-state';
import { Select, type SelectOption } from '../shared/ui/select';
import { Button } from '../shared/ui/button';
import { Field } from '../shared/ui/field';
import { Card } from '../shared/ui/card';
import { List } from '../shared/ui/list';
import { PageHeader } from '../shared/ui/page-header';
import { Empty } from '../shared/ui/empty';

/** Start screen (D61): open, create, recent projects. Nothing here is mandatory. */
@Component({
  selector: 'wyon-welcome',
  imports: [Empty, PageHeader, List, Card, Button, TranslocoPipe, DatePipe, Select, Field],
  template: `
    <section class="page" data-testid="welcome">
      <wyon-page-header [heading]="'welcome.title' | transloco" />

      @if (project.project(); as p) {
        <p class="muted" data-testid="welcome-current">{{ 'welcome.current' | transloco: { title: p.meta.title } }}</p>
      }

      <div class="grid2">
        <div wyon-card>
          <h2>{{ 'welcome.open' | transloco }}</h2>
          <button type="button" wyon-button variant="primary" [disabled]="project.busy()" (click)="open()" data-testid="open-project">
            {{ 'welcome.open-button' | transloco }}
          </button>
          @if (project.recent().length) {
            <h3>{{ 'welcome.recent' | transloco }}</h3>
            <ul wyon-list variant="lines" data-testid="recent-list">
              @for (r of project.recent(); track r.folder) {
                <li class="row wrap">
                  <button type="button" wyon-button variant="link" (click)="openRecent(r.folder)" data-testid="recent-item">
                    {{ r.title || r.folder }}
                  </button>
                  <span class="muted small">{{ r.folder }}</span>
                  @if (r.openedAt) {
                    <span class="muted small">{{ r.openedAt | date: 'medium' }}</span>
                  }
                </li>
              }
            </ul>
          } @else {
            <p wyon-empty data-testid="recent-empty">{{ 'welcome.no-recent' | transloco }}</p>
          }
        </div>

        <form wyon-card (submit)="create($event)">
          <h2>{{ 'welcome.create' | transloco }}</h2>
          <label wyon-field [label]="'welcome.project-title' | transloco">
            <input type="text" [value]="title()" (input)="title.set(value($event))" data-testid="new-title" />
          </label>
          <div wyon-field [label]="'welcome.work-language' | transloco">
            <wyon-select [label]="'welcome.work-language' | transloco" [options]="languageOptions()" [value]="language()" [block]="true" (valueChange)="language.set($event)" testId="new-language" />
          </div>
          <button type="submit" wyon-button variant="primary" [disabled]="project.busy() || title().trim() === ''" data-testid="create-project">
            {{ 'welcome.create-button' | transloco }}
          </button>
        </form>
      </div>
    </section>
  `,
})
export class Welcome implements OnInit {
  protected readonly project = inject(ProjectState);
  protected readonly languages = inject(LanguageService);
  private readonly router = inject(Router);

  protected readonly title = signal('');
  protected readonly language = signal('fr');
  protected readonly languageOptions = computed<SelectOption[]>(() => this.languages.workPacks().map((pack) => ({ id: pack.code, label: pack.name })));

  /** The list is re-read on every display: a folder may have disappeared since the last read. */
  async ngOnInit(): Promise<void> {
    await this.project.refreshRecent();
  }

  protected value(event: Event): string {
    return (event.target as HTMLInputElement | HTMLSelectElement).value;
  }

  protected async open(): Promise<void> {
    if (await this.project.open()) {
      await this.router.navigateByUrl('/home');
    }
  }

  protected async openRecent(folder: string): Promise<void> {
    if (await this.project.openRecent(folder)) {
      await this.router.navigateByUrl('/home');
    }
  }

  protected async create(event: Event): Promise<void> {
    event.preventDefault();
    const title = this.title().trim();
    if (title !== '' && (await this.project.create({ title, language: this.language() }))) {
      this.title.set('');
      await this.router.navigateByUrl('/home');
    }
  }
}
