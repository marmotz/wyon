import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import type { Problem } from '@wyon/core';
import { BibleStore } from '../bible/bible-store';
import { ProjectState } from '../core/project/project-state';
import { Button } from '../shared/ui/button';
import { Chip } from '../shared/ui/chip';
import { Callout } from '../shared/ui/callout';
import { List } from '../shared/ui/list';
import { Card } from '../shared/ui/card';
import { Empty } from '../shared/ui/empty';
import { problemText, reasonText } from './problem-text';
import { Icon } from '../shared/ui/icon';
import { Tooltip } from '../shared/ui/tooltip';

/**
 * Consistency block of the project home (consistency-check.md): problems are reported, tools are offered, the author decides.
 * Nothing here blocks anything (D9, D55); a problem can be ignored for the session.
 */
@Component({
  selector: 'wyon-consistency-panel',
  imports: [Empty, Icon, Tooltip, Card, List, Callout, Chip, Button, RouterLink, TranslocoPipe],
  template: `
    <section data-testid="consistency">
      <h2>{{ 'consistency.title' | transloco }}</h2>
      <div wyon-card class="consistency-box">
        <div class="consistency-actions">
          @if (visible().length === 0) {
            <p wyon-empty class="consistency-status" data-testid="all-clear">{{ 'consistency.none' | transloco }}</p>
          } @else {
            <p class="muted consistency-status">{{ 'consistency.count' | transloco: { count: visible().length } }}</p>
          }
          <button type="button" wyon-button size="sm" (click)="recheck()" data-testid="recheck">{{ 'consistency.recheck' | transloco }}</button>
          @if (repairable() > 0) {
            <button type="button" wyon-button size="sm" variant="primary" (click)="repair()" data-testid="repair">
              {{ 'consistency.repair' | transloco: { count: repairable() } }}
            </button>
          }
        </div>

        @if (done() !== null) {
          <p wyon-callout role="status" data-testid="repaired">{{ 'consistency.repaired' | transloco: { count: done() } }}</p>
        }

        @if (unreadable().length) {
          <div wyon-callout variant="warn" role="alert" data-testid="unreadable">
            <p>{{ 'consistency.unreadable' | transloco }}</p>
            <ul>
              @for (u of unreadable(); track u.path) {
                <li>{{ u.path }}: {{ reason(u.reason) }}</li>
              }
            </ul>
          </div>
        }

        @if (visible().length > 0) {
          <ul wyon-list variant="lines" data-testid="problem-list">
            @for (p of shown(); track $index) {
              <li class="problem row" [class.error-row]="p.severity === 'error'" data-testid="problem">
                <span wyon-chip class="kind" [tone]="p.severity === 'error' ? 'danger' : 'neutral'">{{ 'consistency.kind.' + p.kind | transloco }}</span>
                <span class="message">{{ message(p) }}</span>
                <span class="actions row">
                  @if (p.repairable) {
                    <span wyon-chip class="small">{{ 'consistency.repairable' | transloco }}</span>
                  }
                  @if (sheetId(p); as id) {
                    <a
                      wyon-button
                      icon
                      [routerLink]="['/bible/sheets', id]"
                      [attr.aria-label]="'consistency.open-sheet' | transloco"
                      (mouseenter)="showHint($event, p, 'consistency.open-sheet')"
                      (focus)="showHint($event, p, 'consistency.open-sheet')"
                      (mouseleave)="hint.set(null)"
                      (blur)="hint.set(null)"
                      data-testid="problem-open"
                    >
                      <svg wyon-icon name="external"></svg>
                    </a>
                  }
                  <button
                    type="button"
                    wyon-button
                    icon
                    [attr.aria-label]="'consistency.ignore' | transloco"
                    (click)="ignore(p)"
                    (mouseenter)="showHint($event, p, 'consistency.ignore')"
                    (focus)="showHint($event, p, 'consistency.ignore')"
                    (mouseleave)="hint.set(null)"
                    (blur)="hint.set(null)"
                    data-testid="problem-ignore"
                  >
                    <svg wyon-icon name="eye-off"></svg>
                  </button>
                </span>
                @if (hint(); as h) {
                  @if (h.problem === p) {
                    <wyon-tooltip [text]="h.key | transloco" [x]="h.x" [y]="h.y" [align]="90" data-testid="problem-tooltip" />
                  }
                }
              </li>
            }
          </ul>
          @if (visible().length > foldedSize) {
            <button type="button" wyon-button size="sm" class="fold" [attr.aria-expanded]="expanded()" (click)="expanded.set(!expanded())" data-testid="problems-fold">
              {{ (expanded() ? 'consistency.show-less' : 'consistency.show-all') | transloco: { count: visible().length } }}
              <svg wyon-icon name="chevron-down"></svg>
            </button>
          }
        }
        @if (ignored().size > 0) {
          <button type="button" wyon-button variant="ghost" (click)="ignored.set(emptySet)" data-testid="show-ignored">
            {{ 'consistency.show-ignored' | transloco: { count: ignored().size } }}
          </button>
        }
      </div>
    </section>
  `,
  styles: `
    :host { display: block; }
    h2 { text-align: center; }
    .consistency-actions { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 0.5rem; }
    .problem { position: relative; }
    .kind, .actions { flex: none; }
    .actions { gap: 0.25rem; }
    .message { flex: 1 1 0; min-width: 0; overflow-wrap: anywhere; }
    .consistency-status { margin: 0 auto 0 0; }
    .fold { display: flex; justify-content: center; width: 100%; margin-top: 0.75rem; }
    .fold svg { width: 1rem; height: 1rem; }
    .fold[aria-expanded='true'] svg { transform: rotate(180deg); }
  `,
})
export class ConsistencyPanel {
  protected readonly project = inject(ProjectState);
  private readonly bible = inject(BibleStore);
  private readonly transloco = inject(TranslocoService);

  protected readonly emptySet: ReadonlySet<Problem> = new Set();
  protected readonly ignored = signal<ReadonlySet<Problem>>(this.emptySet);
  protected readonly done = signal<number | null>(null);
  protected readonly expanded = signal(false);
  protected readonly hint = signal<{ readonly problem: Problem; readonly key: string; readonly x: number; readonly y: number } | null>(null);
  /** Problems listed while folded, so the block does not push the rest of the home page away. */
  protected readonly foldedSize = 5;

  protected readonly problems = computed(() => this.project.report()?.problems ?? []);
  protected readonly unreadable = computed(() => this.project.report()?.unreadable ?? []);
  protected readonly visible = computed(() => this.problems().filter((p) => !this.ignored().has(p)));
  protected readonly shown = computed(() => (this.expanded() ? this.visible() : this.visible().slice(0, this.foldedSize)));
  protected readonly repairable = computed(() => this.visible().filter((p) => p.repairable).length);

  constructor() {
    void this.project.recheck();
    if (!this.bible.loaded()) {
      void this.bible.load();
    }
  }

  protected message(problem: Problem): string {
    return problemText(problem, this.transloco);
  }

  protected reason(reason: string): string {
    return reasonText(reason, this.transloco);
  }

  /** Places the hint of an action over it, inside its row. */
  protected showHint(event: Event, problem: Problem, key: string): void {
    const target = event.currentTarget as HTMLElement;
    this.hint.set({ problem, key, x: target.offsetLeft + target.offsetWidth / 2, y: target.offsetTop });
  }

  /** The sheet the problem is shown on, when it is one. */
  protected sheetId(problem: Problem): string | null {
    return problem.entityId !== undefined && this.bible.byId().has(problem.entityId) ? problem.entityId : null;
  }

  protected ignore(problem: Problem): void {
    this.hint.set(null);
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
