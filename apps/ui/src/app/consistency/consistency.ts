import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import type { Problem } from '@wyon/core';
import { BibleStore } from '../bible/bible-store';
import { ProjectState } from '../core/project/project-state';
import { Button } from '../shared/ui/button';
import { Chip } from '../shared/ui/chip';
import { Callout } from '../shared/ui/callout';
import { List } from '../shared/ui/list';
import { PageHeader } from '../shared/ui/page-header';
import { Empty } from '../shared/ui/empty';

/**
 * Consistency check (consistency-check.md): problems are reported, tools are offered, the author decides.
 * Nothing here blocks anything (D9, D55); a problem can be ignored for the session.
 */
@Component({
  selector: 'wyon-consistency',
  imports: [Empty, PageHeader, List, Callout, Chip, Button, RouterLink, TranslocoPipe],
  template: `
    <section class="page" data-testid="consistency">
      <wyon-page-header [heading]="'nav.consistency' | transloco" actions>
        <button type="button" wyon-button (click)="recheck()" data-testid="recheck">{{ 'consistency.recheck' | transloco }}</button>
        <button type="button" wyon-button variant="primary" [disabled]="repairable() === 0" (click)="repair()" data-testid="repair">
          {{ 'consistency.repair' | transloco: { count: repairable() } }}
        </button>
      </wyon-page-header>

      @if (done() !== null) {
        <p wyon-callout role="status" data-testid="repaired">{{ 'consistency.repaired' | transloco: { count: done() } }}</p>
      }

      @if (unreadable().length) {
        <div wyon-callout variant="warn" role="alert" data-testid="unreadable">
          <p>{{ 'consistency.unreadable' | transloco }}</p>
          <ul>
            @for (u of unreadable(); track u.path) {
              <li>{{ u.path }}: {{ u.reason }}</li>
            }
          </ul>
        </div>
      }

      @if (visible().length === 0) {
        <p wyon-empty data-testid="all-clear">{{ 'consistency.none' | transloco }}</p>
      } @else {
        <p class="muted">{{ 'consistency.count' | transloco: { count: visible().length } }}</p>
        <ul wyon-list variant="lines" data-testid="problem-list">
          @for (p of visible(); track $index) {
            <li class="problem row wrap" [class.error-row]="p.severity === 'error'" data-testid="problem">
              <span wyon-chip [tone]="p.severity === 'error' ? 'danger' : 'neutral'">{{ 'consistency.kind.' + p.kind | transloco }}</span>
              <span class="grow">{{ p.message }}</span>
              @if (p.repairable) {
                <span wyon-chip class="small">{{ 'consistency.repairable' | transloco }}</span>
              }
              @if (sheetId(p); as id) {
                <a wyon-button variant="ghost" [routerLink]="['/bible/sheets', id]" data-testid="problem-open">{{ 'consistency.open-sheet' | transloco }}</a>
              }
              <button type="button" wyon-button variant="ghost" (click)="ignore(p)" data-testid="problem-ignore">{{ 'consistency.ignore' | transloco }}</button>
            </li>
          }
        </ul>
      }
      @if (ignored().size > 0) {
        <button type="button" wyon-button variant="ghost" (click)="ignored.set(emptySet)" data-testid="show-ignored">
          {{ 'consistency.show-ignored' | transloco: { count: ignored().size } }}
        </button>
      }
    </section>
  `,
})
export class Consistency {
  protected readonly project = inject(ProjectState);
  private readonly bible = inject(BibleStore);

  protected readonly emptySet: ReadonlySet<Problem> = new Set();
  protected readonly ignored = signal<ReadonlySet<Problem>>(this.emptySet);
  protected readonly done = signal<number | null>(null);

  protected readonly problems = computed(() => this.project.report()?.problems ?? []);
  protected readonly unreadable = computed(() => this.project.report()?.unreadable ?? []);
  protected readonly visible = computed(() => this.problems().filter((p) => !this.ignored().has(p)));
  protected readonly repairable = computed(() => this.visible().filter((p) => p.repairable).length);

  constructor() {
    void this.project.recheck();
    if (!this.bible.loaded()) {
      void this.bible.load();
    }
  }

  /** The sheet the problem is shown on, when it is one. */
  protected sheetId(problem: Problem): string | null {
    return problem.entityId !== undefined && this.bible.byId().has(problem.entityId) ? problem.entityId : null;
  }

  protected ignore(problem: Problem): void {
    this.ignored.update((set) => new Set([...set, problem]));
  }

  protected async recheck(): Promise<void> {
    this.ignored.set(this.emptySet);
    this.done.set(null);
    await this.project.recheck();
  }

  protected async repair(): Promise<void> {
    this.done.set(await this.project.repair());
    this.ignored.set(this.emptySet);
  }
}
