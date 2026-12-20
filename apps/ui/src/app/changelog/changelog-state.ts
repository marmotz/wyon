import { InjectionToken, Service, inject, signal } from '@angular/core';
import { AppSettingsService } from '../core/settings/app-settings.service';
import { CHANGELOG, type ChangelogVersion } from './journal.generated';

/** The embedded journal, newest version first. A token so that tests can provide their own. */
export const CHANGELOG_JOURNAL = new InjectionToken<readonly ChangelogVersion[]>('changelog journal', { providedIn: 'root', factory: () => CHANGELOG });

/** Numeric comparison of two `X.Y.Z` versions; NaN when one of them is not a version. */
export function compareVersions(a: string, b: string): number {
  const parse = (v: string): number[] | null => /^(\d+)\.(\d+)\.(\d+)$/.exec(v)?.slice(1).map(Number) ?? null;
  const left = parse(a);
  const right = parse(b);
  if (!left || !right) return NaN;
  return left[0]! - right[0]! || left[1]! - right[1]! || left[2]! - right[2]!;
}

/** What the changelog page has to show after an update. */
@Service()
export class ChangelogState {
  private readonly journal = inject(CHANGELOG_JOURNAL);
  private readonly settings = inject(AppSettingsService);
  private pending = false;

  /** Versions that arrived since the last announced one. */
  readonly unseen = signal<readonly string[]>([]);

  /** At startup, once the settings are loaded: records the current version and decides whether to open the page. */
  async check(): Promise<void> {
    const current = this.journal[0]?.version;
    if (current === undefined) return;
    const { changelogSeen: seen, showChangelog } = this.settings.settings();
    const order = seen === undefined ? NaN : compareVersions(seen, current);
    if (order >= 0) return;
    await this.settings.update({ changelogSeen: current });
    // No readable previous version: a first launch, nothing to announce.
    if (Number.isNaN(order) || !showChangelog) return;
    this.unseen.set(this.journal.filter((v) => compareVersions(seen!, v.version) < 0).map((v) => v.version));
    this.pending = true;
  }

  /** True once after `check` asked for the page, for the startup redirection. */
  takePending(): boolean {
    const pending = this.pending;
    this.pending = false;
    return pending;
  }
}
