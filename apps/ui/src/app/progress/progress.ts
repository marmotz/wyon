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
import { Button } from '../shared/ui/button';
import { Empty } from '../shared/ui/empty';
import { Icon } from '../shared/ui/icon';
import { ToggleAll } from '../shared/ui/toggle-all';
import { formatDay } from '../shared/ui/date-format';
import { LanguageService } from '../core/i18n/i18n';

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
  imports: [Button, Empty, Icon, ToggleAll, PageHeader, List, Card, StatusChip, TranslocoPipe, WritingCalendar, Field, Checkbox, DateField],
  template: `
    <section class="page" data-testid="progress">
      <wyon-page-header [heading]="'nav.progress' | transloco" />

      @if (view(); as v) {
        <ul wyon-list class="progress-stats" data-testid="counters">
          <li wyon-card>
            <strong data-testid="total-words">{{ v.totalWords }}</strong>
            <span>{{ 'progress.total' | transloco }}</span>
            @if (v.goals.project?.date; as date) {
              <small class="detail" data-testid="project-due">{{ 'progress.due' | transloco: { date: day(date) } }}</small>
            }
            @if (v.goals.project; as g) {
              <div class="goal" data-testid="gauge-project">
                <progress [value]="g.done" [max]="g.target" [attr.aria-label]="'progress.goal-project' | transloco"></progress>
                <small>{{ gauge(g) }}</small>
              </div>
            }
          </li>
          <li wyon-card>
            <strong data-testid="today-net">{{ v.today.net }}</strong>
            <span>{{ 'progress.today' | transloco }}</span>
            <small class="detail">+{{ v.today.added }} / -{{ v.today.removed }}</small>
            @if (v.goals.daily; as g) {
              <div class="goal" data-testid="gauge-daily">
                <progress [value]="g.done" [max]="g.target" [attr.aria-label]="'progress.goal-daily' | transloco"></progress>
                <small>{{ gauge(g) }}</small>
              </div>
            }
          </li>
          <li wyon-card>
            <strong data-testid="session-net">{{ v.session.net }}</strong>
            <span>{{ 'progress.session' | transloco }}</span>
          </li>
          @if (v.display.streak) {
            <li wyon-card>
              <strong data-testid="streak-current">{{ v.streak.current }}</strong>
              <span>{{ 'progress.streak' | transloco: { count: v.streak.current } }}</span>
              <small class="detail" data-testid="streak-longest">{{ 'progress.streak-longest' | transloco: { count: v.streak.longest } }}</small>
            </li>
          }
        </ul>

        <h2>{{ 'progress.calendar' | transloco }}</h2>
        <div wyon-card>
          <wyon-writing-calendar [entries]="calendar()" [today]="v.today.date" />
        </div>

        <h2>{{ 'progress.statuses' | transloco }}</h2>
        <ul wyon-list class="row wrap" data-testid="status-breakdown">
          @for (row of statusRows(); track row.id) {
            <li wyon-status-chip [attr.data-status]="row.id" [color]="statusColor(row.id)">{{ row.label }}: <strong>{{ row.count }}</strong> / {{ v.textCount }}</li>
          }
        </ul>

        <div class="row wrap plan-head">
          <h2 class="grow">{{ 'progress.plan' | transloco }}</h2>
          @if (sectionIds().length) {
            <wyon-toggle-all [expanded]="anyExpanded()" (toggled)="toggleAll()" testId="progress-toggle-all" />
          }
        </div>
        <p class="muted small">{{ 'progress.plan-hint' | transloco }}</p>
        <div wyon-card class="plan-card">
          <ul wyon-list variant="tree" data-testid="progress-tree">
            @for (row of rows(); track row.node.id) {
              <li class="tree-row" [class.section]="row.node.kind === 'section'" [style.padding-inline-start.rem]="0.5 + row.depth * 1.4" [attr.data-kind]="row.node.kind" [attr.data-id]="row.node.id" data-testid="progress-row">
                @if (row.node.kind === 'section') {
                  <button type="button" wyon-button variant="ghost" class="fold" [attr.aria-label]="'structure.fold' | transloco" [attr.aria-expanded]="!collapsed().has(row.node.id)" (click)="toggleSection(row.node.id)" data-testid="progress-fold">
                    <svg wyon-icon name="chevron-down" class="chevron" [class.closed]="collapsed().has(row.node.id)"></svg>
                  </button>
                } @else {
                  <span class="fold-space" aria-hidden="true"></span>
                }
                <svg wyon-icon class="node-icon" [name]="row.node.kind === 'section' ? 'folder' : 'document'"></svg>
                <span class="grow title">{{ row.node.title || ('structure.untitled' | transloco) }}</span>
                @if (row.node.kind === 'text' && row.node.status; as s) {
                  <span wyon-status-chip [color]="statusColor(s)">{{ statusLabel(s) }}</span>
                }
                @if (row.node.kind === 'section') {
                  <span class="muted small" data-testid="section-count">{{ 'progress.section-count' | transloco: { texts: row.node.textCount } }}</span>
                }
                @if (row.node.goal; as g) {
                  <span class="row-goal muted small" data-testid="row-goal">
                    <progress [value]="g.done" [max]="g.target" [attr.aria-label]="'progress.node-goal' | transloco"></progress>
                    {{ gauge(g) }}
                  </span>
                }
                <span class="words" data-testid="row-words">{{ row.node.words }}</span>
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
            } @empty {
              <li wyon-empty>{{ 'structure.empty' | transloco }}</li>
            }
          </ul>
        </div>
        @if (v.unplaced.length > 0) {
          <h3>{{ 'progress.unplaced' | transloco }}</h3>
          <div wyon-card class="plan-card">
            <ul wyon-list variant="tree">
              @for (node of v.unplaced; track node.id) {
                <li class="tree-row" data-testid="progress-row" [attr.data-id]="node.id">
                  <svg wyon-icon class="node-icon" name="document"></svg>
                  <span class="grow title">{{ node.title || ('structure.untitled' | transloco) }}</span>
                  @if (node.goal; as g) {
                    <span class="row-goal muted small" data-testid="row-goal">
                      <progress [value]="g.done" [max]="g.target" [attr.aria-label]="'progress.node-goal' | transloco"></progress>
                      {{ gauge(g) }}
                    </span>
                  }
                  <span class="words" data-testid="row-words">{{ node.words }}</span>
                  <input
                    type="number"
                    min="1"
                    class="goal-input"
                    [attr.aria-label]="'progress.node-goal' | transloco"
                    [placeholder]="'progress.node-goal' | transloco"
                    [value]="node.goal?.target ?? ''"
                    (change)="setNodeGoal(node, $event)"
                    data-testid="node-goal"
                  />
                </li>
              }
            </ul>
          </div>
        }

        <h2>{{ 'progress.goals' | transloco }}</h2>
        <p class="muted small">{{ 'progress.goals-hint' | transloco }}</p>
        <form wyon-card class="grid2" novalidate (submit)="$event.preventDefault()" (focusout)="saveGoals()" data-testid="goals-form">
          <label wyon-field [label]="'progress.goal-project' | transloco">
            <input type="number" min="1" [value]="draft().project" (input)="edit('project', $event)" data-testid="goal-project" />
          </label>
          <label wyon-field [label]="'progress.goal-project-date' | transloco">
            <wyon-date-field testId="goal-date" [value]="draft().date" (valueChange)="setDate($event)" (committed)="saveGoals()" />
          </label>
          <label
            wyon-field
            [label]="'progress.goal-daily' | transloco"
            [hint]="v.computedDaily && isAutoDaily(v.computedDaily) ? ('progress.daily-computed' | transloco) : ''"
            [error]="v.computedDaily && isLowDaily(v.computedDaily) ? ('progress.daily-low' | transloco: { count: v.computedDaily }) : null"
          >
            <input
              type="number"
              min="1"
              [value]="draft().daily || (typingDaily() ? '' : (v.computedDaily ?? ''))"
              (input)="typingDaily.set(true); edit('daily', $event)"
              (blur)="typingDaily.set(false)"
              data-testid="goal-daily"
            />
          </label>
          <div wyon-field class="options">
            <wyon-checkbox row [checked]="draft().counter" (checkedChange)="toggle('counter', $event)" testId="show-counter">{{ 'progress.show-counter' | transloco }}</wyon-checkbox>
            <wyon-checkbox row [checked]="draft().streak" (checkedChange)="toggle('streak', $event)" testId="show-streak">{{ 'progress.show-streak' | transloco }}</wyon-checkbox>
          </div>
        </form>
        @if (invalid(); as problem) {
          <p class="error small" role="alert" data-testid="goals-invalid">{{ problem | transloco }}</p>
        }
      }
    </section>
  `,
  styles: `
    .progress-stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr)); gap: 0.75rem; margin-bottom: 1.5rem; }
    /* the cards share their rows (number, caption, detail, gauge), so that the gauges stay level */
    .progress-stats li { display: grid; grid-row: span 4; grid-template-rows: subgrid; row-gap: 0; justify-items: center; align-content: start; text-align: center; color: var(--muted); font-size: 0.85rem; }
    .progress-stats strong { color: var(--text); font-size: 1.8rem; letter-spacing: -0.02em; }
    .goal { display: flex; flex-direction: column; align-items: center; gap: 0.15rem; width: 100%; grid-row: 4; align-self: start; padding-top: 0.6rem; }
    .detail { grid-row: 3; }
    progress { appearance: none; border: 0; width: 100%; height: 6px; border-radius: 99px; overflow: hidden; background: var(--surface-2); }
    progress::-webkit-progress-bar { background: var(--surface-2); }
    progress::-webkit-progress-value { background: var(--accent); }
    .plan-head { margin: 1.75rem 0 0.6rem; }
    .plan-head h2 { margin: 0; }
    .plan-card { padding: 0.75rem; }
    .plan-card ul { display: flex; flex-direction: column; gap: 2px; margin: 0; }
    .tree-row { cursor: default; gap: 0.6rem; }
    .row-goal { display: flex; flex-direction: column; align-items: flex-end; gap: 0.15rem; }
    .words { min-width: 3.5rem; text-align: right; font-variant-numeric: tabular-nums; }
    form.grid2 { align-items: start; } /* a hint under one field must not move the others */
    .options { grid-column: 1 / -1; }
    .goal-input { width: 10rem; padding-block: 0.2rem; }
  `,
})
export class Progress {
  private readonly api = inject(WYON_API);
  private readonly notifier = inject(Notifier);
  private readonly project = inject(ProjectState);
  private readonly statusStore = inject(StatusStore);
  private readonly transloco = inject(TranslocoService);

  private readonly language = inject(LanguageService);

  /** Sections folded by the author, on this page only. */
  protected readonly collapsed = signal<ReadonlySet<string>>(new Set());
  protected readonly view = signal<ProgressView | null>(null);
  protected readonly calendar = signal<readonly DayEntry[]>([]);
  /** Translation key of the reason why the goals are not saved. */
  protected readonly invalid = signal<string | null>(null);
  /** While the daily field is being typed in, it may stay empty instead of showing the computed figure. */
  protected readonly typingDaily = signal(false);
  protected readonly draft = signal({ daily: '', project: '', date: '', counter: true, streak: true });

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
        if (node.kind === 'section' && !this.collapsed().has(node.id)) {
          walk(node.children, depth + 1);
        }
      }
    };
    walk(this.view()?.items ?? [], 0);
    return out;
  });

  protected readonly sectionIds = computed(() => {
    const ids = (nodes: readonly ProgressNode[]): string[] => nodes.flatMap((n) => (n.kind === 'section' ? [n.id, ...ids(n.children)] : []));
    return ids(this.view()?.items ?? []);
  });

  protected readonly anyExpanded = computed(() => this.sectionIds().some((id) => !this.collapsed().has(id)));

  constructor() {
    effect(() => {
      this.project.revision();
      if (this.project.isOpen()) {
        untracked(() => void this.load());
      }
    });
  }

  protected toggleSection(id: string): void {
    this.collapsed.update((set) => {
      const next = new Set(set);
      if (!next.delete(id)) {
        next.add(id);
      }
      return next;
    });
  }

  protected toggleAll(): void {
    this.collapsed.set(new Set(this.anyExpanded() ? this.sectionIds() : []));
  }

  /** A stored day written in the interface language; noon keeps it from shifting with the time zone. */
  protected day(date: string): string {
    return formatDay(`${date}T12:00:00`, this.language.active());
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
      project: goals.project?.words.toString() ?? '',
      date: goals.project?.date ?? '',
      counter: goals.display.counter,
      streak: goals.display.streak,
    });
  }

  protected edit(key: 'daily' | 'project', event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.draft.update((d) => ({ ...d, [key]: value }));
  }

  protected setDate(date: string): void {
    this.draft.update((d) => ({ ...d, date }));
  }

  /** No figure of the author's own: the daily goal follows the project date. */
  protected isAutoDaily(computed: number): boolean {
    const typed = parseGoal(this.draft().daily);
    return typed === null || typed === computed;
  }

  protected isLowDaily(computed: number): boolean {
    const typed = parseGoal(this.draft().daily);
    return typed !== null && typed < computed;
  }

  protected toggle(key: 'counter' | 'streak', checked: boolean): void {
    this.draft.update((d) => ({ ...d, [key]: checked }));
    void this.saveGoals();
  }

  protected async saveGoals(): Promise<void> {
    const d = this.draft();
    const daily = parseGoal(d.daily);
    const project = parseGoal(d.project);
    if ([daily, project].some((n) => Number.isNaN(n))) {
      this.invalid.set('progress.goal-invalid');
      return;
    }
    if (project !== null && d.date !== '' && !/^\d{4}-\d{2}-\d{2}$/.test(d.date)) {
      this.invalid.set('progress.date-invalid');
      return;
    }
    this.invalid.set(null);
    const patch: GoalsPatch = {
      // the computed figure is never stored, so that it keeps following the project goal and date
      daily: daily === this.view()?.computedDaily ? null : daily,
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
