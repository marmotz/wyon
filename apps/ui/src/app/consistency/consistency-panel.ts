import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import type { FixChoice, Problem } from '@wyon/core';
import { BibleStore } from '../bible/bible-store';
import { ProjectState } from '../core/project/project-state';
import { Button } from '../shared/ui/button';
import { Chip } from '../shared/ui/chip';
import { Callout } from '../shared/ui/callout';
import { List } from '../shared/ui/list';
import { Card } from '../shared/ui/card';
import { Confirm } from '../shared/ui/confirm';
import { ContextMenu } from '../shared/ui/context-menu';
import { Dialog } from '../shared/ui/dialog';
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
  imports: [Confirm, ContextMenu, Dialog, Empty, Icon, Tooltip, Card, List, Callout, Chip, Button, RouterLink, TranslocoPipe],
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
            <button type="button" wyon-button size="sm" variant="primary" (click)="plan.set(batch())" data-testid="repair">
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
                  @if (p.fix) {
                    <button
                      type="button"
                      wyon-button
                      icon
                      [attr.aria-label]="'consistency.fix' | transloco"
                      (click)="fix(p, $event, confirm)"
                      (mouseenter)="showHint($event, p, 'consistency.fix')"
                      (focus)="showHint($event, p, 'consistency.fix')"
                      (mouseleave)="hint.set(null)"
                      (blur)="hint.set(null)"
                      data-testid="problem-fix"
                    >
                      <svg wyon-icon name="wrench"></svg>
                    </button>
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

      @if (plan(); as planned) {
        <wyon-dialog [label]="'consistency.plan.title' | transloco" testId="repair-plan" (closed)="plan.set(null)">
          <h2>{{ 'consistency.plan.title' | transloco }}</h2>
          <ul wyon-list variant="lines" class="plan">
            @for (p of planned; track $index) {
              <li data-testid="planned-fix">
                <span class="muted small">{{ message(p) }}</span>
                <strong>{{ action(p) | transloco }}</strong>
              </li>
            }
          </ul>
          <div wyon-callout data-testid="repair-advice">
            <ul>
              @for (a of advice(); track a.key) {
                <li>{{ a.key | transloco: { count: a.count } }}</li>
              }
            </ul>
          </div>
          <div class="dialog-actions">
            <button type="button" wyon-button (click)="plan.set(null)">{{ 'common.cancel' | transloco }}</button>
            <button type="button" wyon-button variant="primary" (click)="repair()" data-autofocus data-testid="repair-apply">{{ 'consistency.plan.apply' | transloco }}</button>
          </div>
        </wyon-dialog>
      }

      <wyon-confirm #confirm [message]="confirmMessage()" [confirmLabel]="'consistency.fix' | transloco" testId="fix-confirm" (confirmed)="confirmed(confirm)" />
      @if (menu(); as m) {
        <wyon-context-menu [x]="m.x" [y]="m.y" testId="fix-choices" (closed)="menu.set(null)">
          @for (c of m.problem.choices ?? []; track c.value) {
            <button type="button" wyon-button variant="ghost" left block role="menuitem" (click)="apply(m.problem, c.value)" data-testid="fix-choice">
              {{ choiceLabel(m.problem, c) }}
            </button>
          }
        </wyon-context-menu>
      }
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
    .plan { max-height: 40vh; overflow: auto; }
    .plan li { display: flex; flex-direction: column; gap: 0.15rem; }
    .dialog-actions { margin-top: 1rem; }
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
  /** The problem whose repair waits for a confirmation. */
  private readonly pending = signal<Problem | null>(null);
  protected readonly menu = signal<{ readonly problem: Problem; readonly x: number; readonly y: number } | null>(null);
  protected readonly confirmMessage = computed(() => {
    const problem = this.pending();
    return problem === null ? '' : this.transloco.translate(`consistency.confirm.${problem.kind}`);
  });
  protected readonly expanded = signal(false);
  protected readonly hint = signal<{ readonly problem: Problem; readonly key: string; readonly x: number; readonly y: number } | null>(null);
  /** Problems listed while folded, so the block does not push the rest of the home page away. */
  protected readonly foldedSize = 5;

  protected readonly problems = computed(() => this.project.report()?.problems ?? []);
  protected readonly unreadable = computed(() => this.project.report()?.unreadable ?? []);
  protected readonly visible = computed(() => this.problems().filter((p) => !this.ignored().has(p)));
  protected readonly shown = computed(() => (this.expanded() ? this.visible() : this.visible().slice(0, this.foldedSize)));
  /** What the one-click repair would do now. */
  protected readonly batch = computed(() => this.visible().filter((p) => p.repairable));
  protected readonly repairable = computed(() => this.batch().length);
  /** The list the author is reading before applying it; null while the window is closed. */
  protected readonly plan = signal<readonly Problem[] | null>(null);
  /** Recommendations shown with that list. */
  protected readonly advice = computed(() => {
    const planned = this.plan() ?? [];
    const others = this.visible().filter((p) => !p.repairable);
    const newer = others.some((p) => p.kind === 'format-newer');
    const choices = others.filter((p) => p.kind !== 'format-newer').length;
    const lines: { key: string; count: number }[] = [{ key: 'consistency.advice.backup', count: 0 }];
    if (planned.some((p) => p.fix === 'confirm')) lines.push({ key: 'consistency.advice.removal', count: 0 });
    if (planned.some((p) => p.kind === 'unreadable-file')) lines.push({ key: 'consistency.advice.header', count: 0 });
    if (newer) lines.push({ key: 'consistency.advice.newer', count: 0 });
    if (choices > 0) lines.push({ key: 'consistency.advice.remaining', count: choices });
    return lines;
  });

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

  /** Repairs at once, asks first, or offers the choices, as the problem needs. */
  protected fix(problem: Problem, event: Event, confirm: Confirm): void {
    this.hint.set(null);
    const button = event.currentTarget as HTMLElement;
    if (problem.fix === 'confirm') {
      this.pending.set(problem);
      confirm.open(button);
    } else if (problem.fix === 'choice') {
      // The menu closes on any click of the window: this one must not reach it.
      event.stopPropagation();
      const rect = button.getBoundingClientRect();
      this.menu.set({ problem, x: Math.max(8, rect.right - 260), y: rect.bottom + 4 });
    } else {
      void this.apply(problem);
    }
  }

  protected confirmed(confirm: Confirm): void {
    confirm.close();
    const problem = this.pending();
    if (problem) void this.apply(problem);
  }

  protected async apply(problem: Problem, choice?: string): Promise<void> {
    this.menu.set(null);
    this.done.set(await this.project.fix(problem, choice));
    this.ignored.set(this.emptySet);
    await this.bible.load();
  }

  protected choiceLabel(problem: Problem, choice: FixChoice): string {
    if (problem.kind === 'unknown-type') return this.transloco.translate(`sheet.type.${choice.value}`);
    const key = problem.kind === 'duplicate-id' ? 'keep' : choice.params?.['relation'] === 'same' ? 'remove-same' : 'remove-before';
    return this.transloco.translate(`consistency.choice.${key}`, choice.params);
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

  /** The key of what the repair of a problem does. */
  protected action(problem: Problem): string {
    const variant = problem.kind === 'unreadable-file' && problem.params?.['reason'] === 'no id' ? 'no-id' : problem.kind;
    return `consistency.action.${variant}`;
  }

  protected async repair(): Promise<void> {
    const planned = this.plan() ?? [];
    this.plan.set(null);
    this.done.set(await this.project.repair(planned));
    this.ignored.set(this.emptySet);
    await this.bible.load();
  }
}
