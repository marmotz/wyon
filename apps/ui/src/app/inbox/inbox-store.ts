import { Service, computed, inject, signal } from '@angular/core';
import {
  noteTitle,
  type ClassifyResult,
  type ClassifyTarget,
  type NoteSummary,
  type PlanViewNode,
  type Selection,
} from '@wyon/core';
import { BibleStore } from '../bible/bible-store';
import { WYON_API } from '../core/api/wyon-api';
import { ProjectState } from '../core/project/project-state';
import { debounced } from '../core/util/debounce';
import { Notifier } from '../core/util/notifier';

export const NOTE_SAVE_DELAY_MS = 400;

export interface SectionOption {
  readonly id: string;
  readonly title: string;
  readonly depth: number;
}

function sectionsOf(nodes: readonly PlanViewNode[], depth = 0): SectionOption[] {
  return nodes.flatMap((n) => (n.kind === 'section' ? [{ id: n.id, title: n.title, depth }, ...sectionsOf(n.children, depth + 1)] : []));
}

/** Inbox state: notes, trash, search, the note being edited, and the classification gestures (D17, D91, D92). */
@Service()
export class InboxStore {
  private readonly api = inject(WYON_API);
  private readonly project = inject(ProjectState);
  private readonly bible = inject(BibleStore);
  private readonly notifier = inject(Notifier);

  readonly notes = signal<readonly NoteSummary[]>([]);
  readonly trash = signal<readonly NoteSummary[]>([]);
  readonly query = signal('');
  readonly view = signal<'inbox' | 'trash'>('inbox');
  readonly selectedId = signal<string | null>(null);
  readonly body = signal('');
  /** Selected part of the open note, for splitting (D70, D91). Null when nothing is selected. */
  readonly selection = signal<Selection | null>(null);
  readonly sections = signal<readonly SectionOption[]>([]);
  readonly lastResult = signal<ClassifyResult | null>(null);

  readonly visible = computed(() => (this.view() === 'inbox' ? this.notes() : this.trash()));
  readonly selected = computed(() => this.visible().find((n) => n.id === this.selectedId()) ?? null);

  private readonly save = debounced(() => void this.persist(), NOTE_SAVE_DELAY_MS);
  private chain: Promise<void> = Promise.resolve();

  async refresh(): Promise<void> {
    const query = this.query().trim();
    const [notes, trash, plan] = await Promise.all([
      this.notifier.attempt(() => this.api.listInbox(query === '' ? undefined : query)),
      this.notifier.attempt(() => this.api.listTrash()),
      this.notifier.attempt(() => this.api.getPlan()),
    ]);
    this.notes.set(notes ?? []);
    this.trash.set(trash ?? []);
    this.sections.set(plan ? sectionsOf(plan.items) : []);
    if (this.selectedId() !== null && !this.visible().some((n) => n.id === this.selectedId())) {
      this.clearSelection();
    }
    await this.project.refreshInboxCount();
  }

  async search(query: string): Promise<void> {
    this.query.set(query);
    await this.refresh();
  }

  async setView(view: 'inbox' | 'trash'): Promise<void> {
    await this.flush();
    this.view.set(view);
    this.clearSelection();
  }

  async select(id: string): Promise<void> {
    await this.flush();
    if (this.view() === 'trash') {
      // The core reads trashed notes only as summaries.
      const summary = this.trash().find((n) => n.id === id);
      if (summary) {
        this.selectedId.set(id);
        this.body.set([summary.title, summary.excerpt].filter(Boolean).join('\n'));
        this.selection.set(null);
      }
      return;
    }
    const note = await this.notifier.attempt(() => this.api.getNote(id));
    if (note) {
      this.selectedId.set(id);
      this.body.set(note.body);
      this.selection.set(null);
    }
  }

  /** Continuous save: every change is written shortly after (D91). Not for notes in the trash. */
  edit(body: string): void {
    this.body.set(body);
    if (this.view() === 'inbox' && this.selectedId() !== null) {
      this.save.call();
    }
  }

  setSelection(start: number, end: number): void {
    this.selection.set(end > start ? { start, end } : null);
  }

  /** Resolves once every pending change is stored. */
  flush(): Promise<void> {
    this.save.flush();
    return this.chain;
  }

  async moveToTrash(id: string): Promise<void> {
    await this.flush();
    if (await this.notifier.attempt(() => this.api.trashNote(id).then(() => true))) {
      await this.refresh();
    }
  }

  async restore(id: string): Promise<void> {
    if (await this.notifier.attempt(() => this.api.restoreNote(id).then(() => true))) {
      await this.refresh();
    }
  }

  async deletePermanently(id: string): Promise<void> {
    if (await this.notifier.attempt(() => this.api.deleteNotePermanently(id).then(() => true))) {
      await this.refresh();
    }
  }

  async emptyTrash(): Promise<number> {
    const count = await this.notifier.attempt(() => this.api.emptyTrash());
    await this.refresh();
    return count ?? 0;
  }

  /**
   * Turns the open note (or only its selected part, which leaves the rest in the inbox) into a sheet or a text.
   * The note never joins an existing sheet (D92).
   */
  async classify(target: ClassifyTarget, id = this.selectedId(), useSelection = true): Promise<ClassifyResult | undefined> {
    if (id === null) {
      return undefined;
    }
    if (id === this.selectedId()) {
      await this.flush();
    }
    const selection = useSelection && id === this.selectedId() ? (this.selection() ?? undefined) : undefined;
    const result = await this.notifier.attempt(() => this.api.classifyNote(id, target, selection));
    if (!result) {
      return undefined;
    }
    this.lastResult.set(result);
    if (result.noteKept && id === this.selectedId()) {
      const note = await this.notifier.attempt(() => this.api.getNote(id));
      if (note) {
        this.body.set(note.body);
      }
      this.selection.set(null);
    } else if (id === this.selectedId()) {
      this.clearSelection();
    }
    await this.refresh();
    this.project.touch();
    if (this.bible.loaded()) {
      await this.bible.load();
    }
    return result;
  }

  titleOf(note: NoteSummary): string {
    return note.title || noteTitle(note.excerpt);
  }

  private clearSelection(): void {
    this.selectedId.set(null);
    this.body.set('');
    this.selection.set(null);
  }

  private persist(): void {
    const id = this.selectedId();
    const body = this.body();
    if (id === null) {
      return;
    }
    this.chain = this.chain.then(async () => {
      if (await this.notifier.attempt(() => this.api.updateNote(id, body).then(() => true))) {
        const list = await this.notifier.attempt(() => this.api.listInbox(this.query().trim() === '' ? undefined : this.query().trim()));
        if (list) {
          this.notes.set(list);
        }
      }
    });
  }
}
