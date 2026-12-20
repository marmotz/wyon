import { Service, computed, effect, inject, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import type { ConsistencyReport, CreateProjectInput, OpenedProject, OpenOutcome, OpenTarget, Problem, RecentProject } from '@wyon/core';
import { WYON_API } from '../api/wyon-api';
import { AppSettingsService } from '../settings/app-settings.service';
import { Notifier } from '../util/notifier';

const APP_NAME = 'WYON';

/** The open project (at most one) and its consistency report (D55). */
@Service()
export class ProjectState {
  private readonly api = inject(WYON_API);
  private readonly title = inject(Title);
  private readonly notifier = inject(Notifier);
  private readonly settings = inject(AppSettingsService);

  readonly project = signal<OpenedProject | null>(null);
  readonly report = signal<ConsistencyReport | null>(null);
  /** Title of the project waiting for the author to choose where it opens, or null (the open-in-window question). */
  readonly pendingOpen = signal<string | null>(null);
  /** The project that stopped a creation, waiting for the author to open it or pick another folder. */
  readonly existing = signal<{ readonly folder: string; readonly nested: boolean } | null>(null);
  readonly recent = signal<readonly RecentProject[]>([]);
  readonly busy = signal(false);
  /** Bumped on every change that other screens may want to reload for. */
  readonly revision = signal(0);

  constructor() {
    // the window title follows the page title: it tells the windows of several projects apart
    effect(() => {
      const name = this.project()?.meta.title;
      this.title.setTitle(name ? `${name} - ${APP_NAME}` : APP_NAME);
    });
  }

  readonly isOpen = computed(() => this.project() !== null);
  readonly problemCount = computed(() => this.report()?.problems.length ?? 0);

  /** Startup (D61): honours the "open the last project" setting. */
  async bootstrap(): Promise<void> {
    await this.refreshRecent();
    // The window may already hold a project (created with it, or reloaded): the shell keeps it.
    const existing = await this.notifier.attempt(() => this.api.getOpenedProject());
    if (existing) {
      this.apply(existing);
      return;
    }
    const settings = this.settings.settings();
    const last = this.recent()[0];
    if (settings.startup === 'last-project' && last) {
      await this.openRecent(last.folder);
    }
  }

  async refreshRecent(): Promise<void> {
    this.recent.set(await this.api.listRecentProjects());
  }

  open(): Promise<boolean> {
    return this.enter(() => this.api.openProject());
  }

  create(input: CreateProjectInput): Promise<boolean> {
    return this.enter(() => this.api.createProject(input));
  }

  openExisting(): Promise<boolean> {
    return this.enter(() => this.api.openExistingProject());
  }

  openRecent(folder: string): Promise<boolean> {
    return this.enter(() => this.api.openRecentProject(folder));
  }

  /** Applies the author's answer to the open-in-window question (or `cancel`). Returns whether a project was entered. */
  resolvePending(target: OpenTarget | 'cancel'): Promise<boolean> {
    return this.enter(() => this.api.resolvePendingOpen(target));
  }

  async close(): Promise<void> {
    await this.notifier.attempt(() => this.api.closeProject());
    this.project.set(null);
    this.report.set(null);
    this.touch();
    await this.refreshRecent();
  }

  /** Re-runs the consistency check (reads only). */
  async recheck(): Promise<void> {
    const report = await this.notifier.attempt(() => this.api.check());
    if (report) {
      this.report.set(report);
    }
  }

  /** Fixes one problem, then checks again. Returns the number of rewritten files. */
  async fix(problem: Problem, choice?: string): Promise<number> {
    const result = await this.notifier.attempt(() => this.api.fixProblem(problem, choice));
    await this.recheck();
    this.touch();
    return result?.filesRewritten ?? 0;
  }

  /** Fixes the listed problems (else what loses nothing), then checks again. Returns the number of rewritten files. */
  async repair(problems?: readonly Problem[]): Promise<number> {
    const result = await this.notifier.attempt(() => this.api.repair(problems));
    await this.recheck();
    this.touch();
    return result?.filesRewritten ?? 0;
  }

  /** Refreshes the open project's title after a rename, without reopening it. */
  applyTitle(title: string): void {
    this.project.update((p) => (p ? { ...p, meta: { ...p.meta, title } } : p));
  }

  /** Signals that sheets, texts or notes changed. */
  touch(): void {
    this.revision.update((n) => n + 1);
  }

  private async enter(work: () => Promise<OpenOutcome | null>): Promise<boolean> {
    this.busy.set(true);
    try {
      const outcome = await this.notifier.attempt(work);
      this.pendingOpen.set(outcome?.kind === 'ask' ? outcome.title : null);
      this.existing.set(outcome?.kind === 'exists' ? outcome : null);
      if (outcome?.kind === 'elsewhere') {
        await this.refreshRecent(); // the project now open in another window joined the recent list
      }
      if (outcome?.kind !== 'opened') {
        return false;
      }
      this.apply(outcome.project);
      await this.refreshRecent();
      return true;
    } finally {
      this.busy.set(false);
    }
  }

  private apply(opened: OpenedProject): void {
    this.project.set(opened);
    this.report.set(opened);
    if (opened.migrated) {
      const { from, to, backupPath } = opened.migrated;
      this.notifier.info('project.migrated', { from, to, path: backupPath });
    }
    if (opened.adopted) {
      this.notifier.info('project.adopted', { count: opened.adopted });
    }
    this.touch();
  }
}
