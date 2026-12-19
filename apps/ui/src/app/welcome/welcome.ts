import { Component, computed, inject, type OnInit, signal } from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { LanguageService } from '../core/i18n/i18n';
import { ProjectState } from '../core/project/project-state';
import { Select, type SelectOption } from '../shared/ui/select';
import { Button } from '../shared/ui/button';
import { Field } from '../shared/ui/field';
import { Card } from '../shared/ui/card';
import { Chip } from '../shared/ui/chip';
import { Dialog } from '../shared/ui/dialog';
import { LocalDatePipe } from '../shared/ui/date-pipe';
import { SheetAvatar } from '../bible/sheet-avatar';
import { List } from '../shared/ui/list';
import { PageHeader } from '../shared/ui/page-header';
import { Empty } from '../shared/ui/empty';

/** Start screen (D61): open, create, recent projects. Nothing here is mandatory. */
@Component({
  selector: 'wyon-welcome',
  imports: [Empty, PageHeader, List, Card, Chip, Dialog, SheetAvatar, Button, TranslocoPipe, LocalDatePipe, Select, Field],
  template: `
    <section class="page" data-testid="welcome">
      <wyon-page-header [heading]="'welcome.title' | transloco" actions>
        <button type="button" wyon-button [disabled]="project.busy()" (click)="open()" data-testid="open-project">
          {{ 'welcome.open-button' | transloco }}
        </button>
        <button type="button" wyon-button variant="primary" (click)="creating.set(true)" data-testid="new-project">
          + {{ 'welcome.new' | transloco }}
        </button>
      </wyon-page-header>

      @if (project.recent().length) {
        <h3>{{ 'welcome.recent' | transloco }}</h3>
        <ul wyon-list class="projects" data-testid="recent-list">
          @for (r of project.recent(); track r.folder) {
            <li>
              <button type="button" wyon-card variant="interactive" class="project" [class.current]="r.folder === project.project()?.folder" [disabled]="project.busy()" (click)="openRecent(r.folder)" data-testid="recent-item">
                <wyon-sheet-avatar [sheet]="{ id: r.folder, title: r.title || r.folder }" />
                <span class="text">
                  <span class="name" data-testid="recent-title">{{ r.title || r.folder }}</span>
                  <span class="muted small folder" [title]="r.folder">{{ r.folder }}</span>
                  @if (r.openedAt) {
                    <span class="muted small">{{ 'welcome.last-opened' | transloco: { date: (r.openedAt | wyonDate) } }}</span>
                  }
                  @if (r.folder === project.project()?.folder) {
                    <span wyon-chip class="badge-open" data-testid="welcome-current">{{ 'welcome.opened' | transloco }}</span>
                  }
                </span>
              </button>
            </li>
          }
        </ul>
      } @else {
        <p wyon-empty data-testid="recent-empty">{{ 'welcome.no-recent' | transloco }}</p>
      }

      @if (project.existing(); as found) {
        <wyon-dialog [label]="'welcome.existing.title' | transloco" testId="existing-project" (closed)="abandon()">
          <h2>{{ 'welcome.existing.title' | transloco }}</h2>
          <p data-testid="existing-message">{{ (found.nested ? 'welcome.existing.nested' : 'welcome.existing.here') | transloco: { folder: found.folder } }}</p>
          <div class="dialog-actions">
            <button type="button" wyon-button variant="primary" data-autofocus [disabled]="project.busy()" (click)="openExisting()" data-testid="existing-open">
              {{ 'welcome.existing.open' | transloco }}
            </button>
            <button type="button" wyon-button [disabled]="project.busy()" (click)="createIn()" data-testid="existing-other">
              {{ 'welcome.existing.other' | transloco }}
            </button>
            <button type="button" wyon-button variant="ghost" (click)="abandon()" data-testid="existing-cancel">{{ 'common.cancel' | transloco }}</button>
          </div>
        </wyon-dialog>
      } @else if (creating()) {
        <wyon-dialog [label]="'welcome.create' | transloco" testId="create-dialog" (closed)="creating.set(false)">
          <form (submit)="create($event)">
            <h2>{{ 'welcome.create' | transloco }}</h2>
            <label wyon-field [label]="'welcome.project-title' | transloco">
              <input type="text" data-autofocus [value]="title()" (input)="title.set(value($event))" data-testid="new-title" />
            </label>
            <div wyon-field [label]="'welcome.work-language' | transloco">
              <wyon-select [label]="'welcome.work-language' | transloco" [options]="languageOptions()" [value]="language()" [block]="true" (valueChange)="language.set($event)" testId="new-language" />
            </div>
            <button type="submit" wyon-button variant="primary" [disabled]="project.busy() || title().trim() === ''" data-testid="create-project">
              {{ 'welcome.create-button' | transloco }}
            </button>
          </form>
        </wyon-dialog>
      }
    </section>
  `,
  styles: `
    .projects { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(28rem, 100%), 1fr)); gap: 0.75rem; }
    .projects li { display: flex; min-width: 0; }
    .projects .project { --avatar-size: 3rem; --avatar-font: 1.25rem; flex: 1; min-width: 0; align-items: flex-start; text-align: left; font: inherit; }
    .projects .project:hover, .projects .project.current { border-color: var(--accent); }
    .projects .project:hover { box-shadow: var(--shadow); }
    .text { display: flex; flex: 1; flex-direction: column; align-items: flex-start; min-width: 0; max-width: 100%; }
    .name { font-weight: 600; font-size: 1.05rem; overflow-wrap: anywhere; }
    .folder { max-width: 100%; overflow-wrap: anywhere; }
    .text .muted { font-weight: 400; }
    .badge-open { align-self: flex-end; }
  `,
})
export class Welcome implements OnInit {
  protected readonly project = inject(ProjectState);
  protected readonly languages = inject(LanguageService);
  private readonly router = inject(Router);

  protected readonly creating = signal(false);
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
    await this.createIn();
  }

  protected abandon(): void {
    this.creating.set(false);
    this.project.existing.set(null);
  }

  protected async openExisting(): Promise<void> {
    this.creating.set(false);
    if (await this.project.openExisting()) {
      await this.router.navigateByUrl('/home');
    }
  }

  /** Asks for a folder and creates the project described by the form in it. */
  protected async createIn(): Promise<void> {
    const title = this.title().trim();
    if (title === '') {
      return;
    }
    const entered = await this.project.create({ title, language: this.language() });
    // the question of where to open it takes over: the form has done its job
    if (entered || this.project.pendingOpen() !== null) {
      this.title.set('');
      this.creating.set(false);
    }
    if (entered) {
      await this.router.navigateByUrl('/home');
    }
  }
}
