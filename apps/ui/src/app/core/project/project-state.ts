import { Service, computed, inject, signal } from '@angular/core';
import type { ConsistencyReport, CreateProjectInput, OpenedProject, RecentProject } from '@wyon/core';
import { WYON_API } from '../api/wyon-api';
import { AppSettingsService } from '../settings/app-settings.service';
import { Notifier } from '../util/notifier';

/** Survives a page reload (dev live reload, Ctrl+R) but not an application restart. */
const SESSION_KEY = 'wyon.session-project';

function sessionFolder(): string | null {
  try {
    return sessionStorage.getItem(SESSION_KEY);
  } catch {
    return null;
  }
}

function rememberSessionFolder(folder: string | null): void {
  try {
    if (folder === null) sessionStorage.removeItem(SESSION_KEY);
    else sessionStorage.setItem(SESSION_KEY, folder);
  } catch {
    // storage unavailable: the reload just lands on the home screen
  }
}

/** The open project (at most one), its consistency report (D55) and the passive inbox counter (D9). */
@Service()
export class ProjectState {
  private readonly api = inject(WYON_API);
  private readonly notifier = inject(Notifier);
  private readonly settings = inject(AppSettingsService);

  readonly project = signal<OpenedProject | null>(null);
  readonly report = signal<ConsistencyReport | null>(null);
  readonly recent = signal<readonly RecentProject[]>([]);
  readonly inboxCount = signal(0);
  readonly busy = signal(false);
  /** True once the opening report has been looked at (or dismissed) by the author. */
  readonly reportDismissed = signal(false);
  /** Bumped on every change that other screens may want to reload for. */
  readonly revision = signal(0);

  readonly isOpen = computed(() => this.project() !== null);
  readonly problemCount = computed(() => this.report()?.problems.length ?? 0);

  /** Startup (D61): honours the "open the last project" setting. */
  async bootstrap(): Promise<void> {
    await this.refreshRecent();
    // A reload keeps the project the author was working on.
    const reloaded = sessionFolder();
    if (reloaded && this.recent().some((r) => r.folder === reloaded) && (await this.openRecent(reloaded))) {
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

  openRecent(folder: string): Promise<boolean> {
    return this.enter(() => this.api.openRecentProject(folder));
  }

  async close(): Promise<void> {
    await this.notifier.attempt(() => this.api.closeProject());
    rememberSessionFolder(null);
    this.project.set(null);
    this.report.set(null);
    this.inboxCount.set(0);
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

  /** Adds the missing side of one-sided links, then checks again. Returns the number of rewritten files. */
  async repair(): Promise<number> {
    const result = await this.notifier.attempt(() => this.api.repair());
    await this.recheck();
    this.touch();
    return result?.filesRewritten ?? 0;
  }

  async refreshInboxCount(): Promise<void> {
    if (!this.isOpen()) {
      this.inboxCount.set(0);
      return;
    }
    const count = await this.notifier.attempt(() => this.api.inboxCount());
    this.inboxCount.set(count ?? 0);
  }

  /** Refreshes the open project's title after a rename, without reopening it. */
  applyTitle(title: string): void {
    this.project.update((p) => (p ? { ...p, meta: { ...p.meta, title } } : p));
  }

  /** Signals that sheets, texts or notes changed. */
  touch(): void {
    this.revision.update((n) => n + 1);
  }

  private async enter(work: () => Promise<OpenedProject | null>): Promise<boolean> {
    this.busy.set(true);
    try {
      const opened = await this.notifier.attempt(work);
      if (!opened) {
        return false;
      }
      rememberSessionFolder(opened.folder);
      this.project.set(opened);
      this.report.set(opened);
      this.reportDismissed.set(false);
      if (opened.migrated) {
        const { from, to, backupPath } = opened.migrated;
        this.notifier.info('project.migrated', { from, to, path: backupPath });
      }
      this.touch();
      await this.refreshInboxCount();
      await this.refreshRecent();
      return true;
    } finally {
      this.busy.set(false);
    }
  }
}
