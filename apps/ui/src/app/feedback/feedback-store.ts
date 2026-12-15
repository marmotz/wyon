import { Service, computed, inject, signal } from '@angular/core';
import {
  WyonError,
  type ExportSnapshotSummary,
  type FeedbackFilter,
  type FeedbackItem,
  type FeedbackRoundSummary,
  type TextSummary,
} from '@wyon/core';
import { WYON_API } from '../core/api/wyon-api';
import { ProjectState } from '../core/project/project-state';
import { Notifier } from '../core/util/notifier';
import { FeedbackBadge } from './feedback-badge';

/**
 * The feedback of the Word rounds (word-exchange.md): rounds, items filtered by person, type, status and text,
 * and every action on an item. Shared by the Retours space and its commands.
 */
@Service()
export class FeedbackStore {
  private readonly api = inject(WYON_API);
  private readonly notifier = inject(Notifier);
  private readonly project = inject(ProjectState);
  private readonly badge = inject(FeedbackBadge);

  readonly rounds = signal<readonly FeedbackRoundSummary[]>([]);
  readonly items = signal<readonly FeedbackItem[]>([]);
  readonly snapshots = signal<readonly ExportSnapshotSummary[]>([]);
  readonly texts = signal<readonly TextSummary[]>([]);
  readonly filter = signal<FeedbackFilter>({});
  readonly selectedId = signal<string | null>(null);
  readonly busy = signal(false);
  /** Items whose passage could not be found any more when the author tried to take them. */
  readonly conflicts = signal<ReadonlySet<string>>(new Set());

  readonly selected = computed(() => this.items().find((i) => i.id === this.selectedId()) ?? null);
  readonly selectedIndex = computed(() => this.items().findIndex((i) => i.id === this.selectedId()));
  /** Names to suggest when associating an author: people already used in a round. */
  readonly persons = computed(() => [...new Set(this.rounds().flatMap((r) => r.authors.flatMap((a) => (a.person ? [a.person] : []))))].sort());
  /** Names to filter by: the person when there is one, else the name found in the Word file. */
  readonly people = computed(() => [...new Set(this.rounds().flatMap((r) => r.authors.map((a) => a.person ?? a.name)))].sort());

  titleOf(textId: string | null): string {
    return textId === null ? '' : (this.texts().find((t) => t.id === textId)?.title ?? textId);
  }

  /** Reads everything again; the selected item stays selected when it is still listed. */
  async load(): Promise<void> {
    if (!this.project.isOpen()) {
      return;
    }
    const filter = this.filter();
    const [rounds, items, snapshots, texts] = await Promise.all([
      this.notifier.attempt(() => this.api.listFeedbackRounds()),
      this.notifier.attempt(() => this.api.listFeedback(filter)),
      this.notifier.attempt(() => this.api.listExportSnapshots()),
      this.notifier.attempt(() => this.api.listTexts()),
    ]);
    this.rounds.set(rounds ?? []);
    this.items.set(items ?? []);
    this.snapshots.set(snapshots ?? []);
    this.texts.set(texts ?? []);
    if (!this.items().some((i) => i.id === this.selectedId())) {
      this.selectedId.set(this.items()[0]?.id ?? null);
    }
    await this.badge.refresh();
  }

  async setFilter(patch: Partial<Record<keyof FeedbackFilter, FeedbackFilter[keyof FeedbackFilter] | null>>): Promise<void> {
    const next: Record<string, unknown> = { ...this.filter() };
    for (const [key, value] of Object.entries(patch)) {
      if (value === null || value === undefined || value === '' || value === false) {
        delete next[key];
      } else {
        next[key] = value;
      }
    }
    this.filter.set(next as FeedbackFilter);
    await this.load();
  }

  select(id: string | null): void {
    this.selectedId.set(id);
  }

  /** Next (or previous, with a negative step) item of the list, wrapping around. */
  move(step: 1 | -1): void {
    const list = this.items();
    if (list.length === 0) {
      return;
    }
    const at = this.selectedIndex();
    this.selectedId.set(list[(at + step + list.length) % list.length]!.id);
  }

  /** Asks for a Word file and keeps its feedback. Returns the round, or null when cancelled or refused. */
  async importWord(): Promise<FeedbackRoundSummary | null> {
    this.busy.set(true);
    try {
      const round = await this.notifier.attempt(() => this.api.importWord());
      if (!round) {
        return null;
      }
      await this.load();
      this.notifier.info('feedback.imported', { count: round.items });
      return round;
    } finally {
      this.busy.set(false);
    }
  }

  async mapAuthor(roundId: string, author: string, person: string): Promise<void> {
    const name = person.trim();
    if (await this.notifier.attempt(() => this.api.mapFeedbackAuthor(roundId, author, name === '' ? null : name))) {
      await this.load();
    }
  }

  /** Takes a proposal into the text (after the optional edit), or accepts a comment. A conflict is shown on the item. */
  async accept(id: string, after?: string): Promise<boolean> {
    this.busy.set(true);
    try {
      await this.api.acceptFeedback(id, after === undefined ? {} : { after });
      this.setConflict(id, false);
      this.project.touch();
      await this.load();
      return true;
    } catch (error) {
      if (error instanceof WyonError && error.code === 'conflict') {
        this.setConflict(id, true);
      } else {
        this.notifier.error(error);
      }
      return false;
    } finally {
      this.busy.set(false);
    }
  }

  private setConflict(id: string, on: boolean): void {
    this.conflicts.update((set) => {
      const next = new Set(set);
      if (on) {
        next.add(id);
      } else {
        next.delete(id);
      }
      return next;
    });
  }

  private async change(work: () => Promise<unknown>): Promise<boolean> {
    try {
      await work();
    } catch (error) {
      this.notifier.error(error);
      return false;
    }
    await this.load();
    return true;
  }

  refuse(id: string): Promise<boolean> {
    return this.change(() => this.api.refuseFeedback(id));
  }

  resolve(id: string): Promise<boolean> {
    return this.change(() => this.api.resolveFeedback(id));
  }

  reopen(id: string): Promise<boolean> {
    return this.change(async () => {
      await this.api.reopenFeedback(id);
      this.setConflict(id, false);
    });
  }

  reply(id: string, text: string): Promise<boolean> {
    return this.change(() => this.api.replyToFeedback(id, { text }));
  }

  /** Places an item that found no text. It can then be taken, and the conflict (if any) is forgotten. */
  attach(id: string, textId: string): Promise<boolean> {
    return this.change(async () => {
      await this.api.attachFeedback(id, textId);
      this.setConflict(id, false);
    });
  }

  async deleteRound(roundId: string): Promise<boolean> {
    const done = await this.change(() => this.api.deleteFeedbackRound(roundId));
    if (done && this.filter().roundId === roundId) {
      await this.setFilter({ roundId: null });
    }
    return done;
  }

  async deleteSnapshot(exportId: string): Promise<boolean> {
    return this.change(() => this.api.deleteExportSnapshot(exportId));
  }
}
