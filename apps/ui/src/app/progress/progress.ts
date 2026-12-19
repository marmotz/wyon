import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import type { DayEntry, GoalState, GoalsPatch, ProgressGoalsView, ProgressNode, ProgressView } from '@wyon/core';
import { NO_STATUS } from '@wyon/core';
import { WYON_API } from '../core/api/wyon-api';
import { ProjectState } from '../core/project/project-state';
import { StatusStore } from '../core/project/status-store';
import { Notifier } from '../core/util/notifier';
import { WritingCalendar } from './writing-calendar';
import { Field } from '../shared/ui/field';
import { Checkbox } from '../shared/ui/checkbox';
import { StatusChip } from '../shared/ui/status-chip';
import { Card } from '../shared/ui/card';
import { List } from '../shared/ui/list';
import { DateField } from '../shared/ui/date-field';
import { PageHeader } from '../shared/ui/page-header';

interface StatusRow {
  readonly id: string;
  readonly label: string;
  readonly count: number;
}

/** A positive whole number from a field, null when empty, NaN when it is not usable. */
export function parseGoal(raw: string): number | null {
  const text = raw.trim();
  if (text === '') {
    return null;
  }
  const n = Number(text);
  return Number.isInteger(n) && n > 0 ? n : Number.NaN;
}

/**
 * Progress space (progress.md): counters, goals (all optional, no penalty), statuses, writing streak and the
 * writing calendar. An author who wants no goal sees none.
 */
@Component({
  selector: 'wyon-progress',
  imports: [PageHeader, List, Card, StatusChip, TranslocoPipe, WritingCalendar, Field, Checkbox, DateField],
  template: `
    <section class="page" data-testid="progress">
      <wyon-page-header [heading]="'nav.progress' | transloco" />

      @if (view(); as v) {
        <ul wyon-list class="stats" data-testid="counters">
          <li><strong data-testid="total-words">{{ v.totalWords }}</strong> {{ 'progress.total' | transloco }}</li>
          <li>
            <strong data-testid="today-net">{{ v.today.net }}</strong> {{ 'progress.today' | transloco }}
            <small class="muted">(+{{ v.today.added }} / -{{ v.today.removed }})</small>
          </li>
          <li><strong data-testid="session-net">{{ v.session.net }}</strong> {{ 'progress.session' | transloco }}</li>
          @if (v.display.streak) {
            <li>
              <strong data-testid="streak-current">{{ v.streak.current }}</strong> {{ 'progress.streak' | transloco: { count: v.streak.current } }}
              <small class="muted" data-testid="streak-longest">{{ 'progress.streak-longest' | transloco: { count: v.streak.longest } }}</small>
            </li>
          }
        </ul>

        <div class="grid2" data-testid="goal-gauges">
          @if (v.goals.daily; as g) {
            <div wyon-card data-testid="gauge-daily">{{ 'progress.goal-daily' | transloco }} {{ gauge(g) }}</div>
          }
          @if (v.goals.session; as g) {
            <div wyon-card data-testid="gauge-session">{{ 'progress.goal-session' | transloco }} {{ gauge(g) }}</div>
          }
          @if (v.goals.project; as g) {
            <div wyon-card data-testid="gauge-project">
              {{ 'progress.goal-project' | transloco }} {{ gauge(g) }}
              @if (g.date) {
                <small class="muted">{{ 'progress.due' | transloco: { date: g.date } }}</small>
              }
            </div>
          }
        </div>

        <h2>{{ 'progress.statuses' | transloco }}</h2>
        <ul wyon-list class="row wrap" data-testid="status-breakdown">
          @for (row of statusRows(); track row.id) {
            <li wyon-status-chip [attr.data-status]="row.id" [color]="statusColor(row.id)">{{ row.label }}: <strong>{{ row.count }}</strong> / {{ v.textCount }}</li>
          }
        </ul>

        <h2>{{ 'progress.goals' | transloco }}</h2>
        <p class="muted small">{{ 'progress.goals-hint' | transloco }}</p>
        <form class="grid2" novalidate (submit)="$event.preventDefault()" (focusout)="saveGoals()" data-testid="goals-form">
          <label wyon-field [label]="'progress.goal-daily' | transloco">
            <input type="number" min="1" [value]="draft().daily" (input)="edit('daily', $event)" data-testid="goal-daily" />
          </label>
          <label wyon-field [label]="'progress.goal-session' | transloco">
            <input type="number" min="1" [value]="draft().session" (input)="edit('session', $event)" data-testid="goal-session" />
          </label>
          <label wyon-field [label]="'progress.goal-project' | transloco">
            <input type="number" min="1" [value]="draft().project" (input)="edit('project', $event)" data-testid="goal-project" />
          </label>
          <div wyon-field [label]="'progress.goal-project-date' | transloco" for="goal-date">
            <wyon-date-field inputId="goal-date" testId="goal-date" [value]="draft().date" (valueChange)="setDate($event)" (committed)="saveGoals()" />
          </div>
          <div wyon-field>
            <wyon-checkbox row [checked]="draft().counter" (checkedChange)="toggle('counter', $event)" testId="show-counter">{{ 'progress.show-counter' | transloco }}</wyon-checkbox>
            <wyon-checkbox row [checked]="draft().streak" (checkedChange)="toggle('streak', $event)" testId="show-streak">{{ 'progress.show-streak' | transloco }}</wyon-checkbox>
          </div>
        </form>
        @if (invalid(); as problem) {
          <p class="error small" role="alert" data-testid="goals-invalid">{{ problem | transloco }}</p>
        }

        <h2>{{ 'progress.calendar' | transloco }}</h2>
        <wyon-writing-calendar [entries]="calendar()" [today]="v.today.date" />

        <h2>{{ 'progress.plan' | transloco }}</h2>
        <p class="muted small">{{ 'progress.plan-hint' | transloco }}</p>
        <ul wyon-list data-testid="progress-tree">
          @for (row of rows(); track row.node.id) {
            <li class="tree-row" [style.padding-inline-start.rem]="0.5 + row.depth * 1.25" [attr.data-kind]="row.node.kind" [attr.data-id]="row.node.id" data-testid="progress-row">
              <span class="grow" [class.section]="row.node.kind === 'section'">{{ row.node.title }}</span>
              @if (row.node.kind === 'text' && row.node.status; as s) {
                <span wyon-status-chip [color]="statusColor(s)">{{ statusLabel(s) }}</span>
              }
              @if (row.node.kind === 'section') {
                <span class="muted small" data-testid="section-count">{{ 'progress.section-count' | transloco: { texts: row.node.textCount } }}</span>
              }
              <span data-testid="row-words">{{ row.node.words }}</span>
              @if (row.node.goal; as g) {
                <span class="muted small" data-testid="row-goal">{{ gauge(g) }}</span>
              }
              <input
                type="number"
                min="1"
                class="goal-input"
                [attr.aria-label]="'progress.node-goal' | transloco"
                [placeholder]="'progress.node-goal' | transloco"
                [value]="row.node.goal?.target ?? ''"
                (change)="setNodeGoal(row.node, $event)"
                data-testid="node-goal"
              />
            </li>
          }
          @if (v.unplaced.length > 0) {
            <li class="muted small">{{ 'progress.unplaced' | transloco }}</li>
            @for (node of v.unplaced; track node.id) {
              <li class="tree-row" data-testid="progress-row" [attr.data-id]="node.id">
                <span class="grow">{{ node.title }}</span>
                <span data-testid="row-words">{{ node.words }}</span>
              </li>
            }
          }
        </ul>
      }
    </section>
  `,
  styles: `
    .goal-input { width: 6rem; }
    .section { font-weight: 700; }
  `,
})
export class Progress {
  private readonly api = inject(WYON_API);
  private readonly notifier = inject(Notifier);
  private readonly project = inject(ProjectState);
  private readonly statusStore = inject(StatusStore);
  private readonly transloco = inject(TranslocoService);

  protected readonly view = signal<ProgressView | null>(null);
  protected readonly calendar = signal<readonly DayEntry[]>([]);
  /** Translation key of the reason why the goals are not saved. */
  protected readonly invalid = signal<string | null>(null);
  protected readonly draft = signal({ daily: '', session: '', project: '', date: '', counter: true, streak: true });

  protected readonly statusRows = computed<readonly StatusRow[]>(() => {
    const v = this.view();
    if (!v) {
      return [];
    }
    const known = this.statusStore.statuses().map((s) => s.id);
    const ids = [...known, ...Object.keys(v.byStatus).filter((id) => id !== NO_STATUS && !known.includes(id)), NO_STATUS];
    return ids
      .filter((id) => id !== NO_STATUS || (v.byStatus[NO_STATUS] ?? 0) > 0)
      .map((id) => ({ id, label: this.statusLabel(id), count: v.byStatus[id] ?? 0 }));
  });

  protected readonly rows = computed(() => {
    const out: { node: ProgressNode; depth: number }[] = [];
    const walk = (nodes: readonly ProgressNode[], depth: number): void => {
      for (const node of nodes) {
        out.push({ node, depth });
        if (node.kind === 'section') {
          walk(node.children, depth + 1);
        }
      }
    };
    walk(this.view()?.items ?? [], 0);
    return out;
  });

  constructor() {
    effect(() => {
      this.project.revision();
      if (this.project.isOpen()) {
        untracked(() => void this.load());
      }
    });
  }

  protected statusColor(id: string): string | undefined {
    return this.statusStore.color(id);
  }

  protected statusLabel(id: string): string {
    if (id === NO_STATUS) {
      return this.transloco.translate('progress.no-status');
    }
    return this.statusStore.label(id);
  }

  /** "120 / 500 words", with the gap and nothing more once reached: no penalty (progress.md). */
  protected gauge(g: GoalState): string {
    return this.transloco.translate(g.remaining === 0 ? 'progress.gauge-reached' : 'progress.gauge', { done: g.done, target: g.target, remaining: g.remaining });
  }

  private async load(): Promise<void> {
    const [view, goals, calendar] = await Promise.all([
      this.notifier.attempt(() => this.api.getProgress()),
      this.notifier.attempt(() => this.api.getProgressGoals()),
      this.notifier.attempt(() => this.api.getWritingCalendar()),
    ]);
    if (view) {
      this.view.set(view);
    }
    if (calendar) {
      this.calendar.set(calendar);
    }
    if (goals) {
      this.fillDraft(goals);
    }
  }

  private fillDraft(goals: ProgressGoalsView): void {
    this.draft.set({
      daily: goals.daily?.toString() ?? '',
      session: goals.session?.toString() ?? '',
      project: goals.project?.words.toString() ?? '',
      date: goals.project?.date ?? '',
      counter: goals.display.counter,
      streak: goals.display.streak,
    });
  }

  protected edit(key: 'daily' | 'session' | 'project', event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.draft.update((d) => ({ ...d, [key]: value }));
  }

  protected setDate(date: string): void {
    this.draft.update((d) => ({ ...d, date }));
  }

  protected toggle(key: 'counter' | 'streak', checked: boolean): void {
    this.draft.update((d) => ({ ...d, [key]: checked }));
    void this.saveGoals();
  }

  protected async saveGoals(): Promise<void> {
    const d = this.draft();
    const daily = parseGoal(d.daily);
    const session = parseGoal(d.session);
    const project = parseGoal(d.project);
    if ([daily, session, project].some((n) => Number.isNaN(n))) {
      this.invalid.set('progress.goal-invalid');
      return;
    }
    if (project !== null && d.date !== '' && !/^\d{4}-\d{2}-\d{2}$/.test(d.date)) {
      this.invalid.set('progress.date-invalid');
      return;
    }
    this.invalid.set(null);
    const patch: GoalsPatch = {
      daily,
      session,
      project: project === null ? null : { words: project, date: d.date === '' ? null : d.date },
      display: { counter: d.counter, streak: d.streak },
    };
    await this.update(patch);
  }

  protected async setNodeGoal(node: ProgressNode, event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const goal = parseGoal(input.value);
    if (Number.isNaN(goal)) {
      input.value = node.goal?.target.toString() ?? '';
      this.notifier.info('progress.goal-invalid');
      return;
    }
    await this.update(node.kind === 'text' ? { texts: { [node.id]: goal } } : { sections: { [node.id]: goal } });
  }

  private async update(patch: GoalsPatch): Promise<void> {
    const goals = await this.notifier.attempt(() => this.api.updateProgressGoals(patch));
    if (goals) {
      this.fillDraft(goals);
      const view = await this.notifier.attempt(() => this.api.getProgress());
      if (view) {
        this.view.set(view);
      }
    }
  }
}
