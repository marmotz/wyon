import { Service, computed, effect, inject, signal, untracked } from '@angular/core';
import type { TextSummary, WyonText } from '@wyon/core';
import { BibleStore } from '../bible/bible-store';
import { WYON_API } from '../core/api/wyon-api';
import { ProjectState } from '../core/project/project-state';
import { Notifier } from '../core/util/notifier';
import { SheetPanelService } from '../shell/panel/sheet-panel.service';
import type { EditorController } from './editor-controller';

export interface OpenTab {
  readonly id: string;
  readonly title: string;
}

export type SaveState = 'idle' | 'saving' | 'saved' | 'error';

/** Small windows opened from the text (D70): choose a sheet to link, or create one from the selection. */
export type WritingDialog = 'link' | 'create-sheet';

/**
 * Open texts and saving (writing.md): one text at a time, tabs to move between them. The page owns the editor;
 * this service owns what must outlive the page (which texts are open) and talks to the project.
 */
@Service()
export class WritingService {
  private readonly api = inject(WYON_API);
  private readonly project = inject(ProjectState);
  private readonly notifier = inject(Notifier);
  private readonly bible = inject(BibleStore);
  private readonly panel = inject(SheetPanelService);

  readonly tabs = signal<readonly OpenTab[]>([]);
  readonly activeId = signal<string | null>(null);
  readonly saveState = signal<SaveState>('idle');
  readonly dialog = signal<WritingDialog | null>(null);
  /** Selection kept while a dialog is open, to give the new sheet its name. */
  readonly dialogText = signal('');
  /** The editor of the page on screen, if any: the commands act on it. */
  readonly controller = signal<EditorController | null>(null);

  readonly activeTab = computed(() => this.tabs().find((t) => t.id === this.activeId()) ?? null);
  /** True when a text is open in an editor that is on screen. */
  readonly ready = computed(() => this.controller() !== null && this.activeId() !== null);

  /** Set by the page on screen: saves pending edits, reloads the text after the project rewrote it. */
  hooks: { flush(): Promise<void>; reload(): Promise<void> } | null = null;

  /** Texts made here that may still be empty: leaving one of those drops it. */
  private readonly fresh = new Set<string>();

  /** Deleted texts: nothing is recorded when the author leaves one. */
  private readonly removed = new Set<string>();

  private folder: string | null = this.project.project()?.folder ?? null;

  constructor() {
    // Another project (or none): its texts cannot stay open.
    effect(() => {
      const folder = this.project.project()?.folder ?? null;
      untracked(() => {
        if (folder !== this.folder) {
          this.folder = folder;
          this.fresh.clear();
          this.tabs.set([]);
          this.activeId.set(null);
          this.saveState.set('idle');
        }
      });
    });
  }

  /** Opens a text in a tab (or goes to its tab) and makes it the current one. */
  async open(id: string, title?: string): Promise<boolean> {
    if (!this.tabs().some((t) => t.id === id)) {
      const known = title ?? (await this.titleOf(id));
      if (known === undefined) {
        return false;
      }
      this.tabs.update((list) => [...list, { id, title: known }]);
    }
    this.activeId.set(id);
    return true;
  }

  activate(id: string): void {
    if (this.tabs().some((t) => t.id === id)) {
      this.activeId.set(id);
    }
  }

  /** Closes a tab; the neighbour on the left (else on the right) becomes current when it was the current one. */
  close(id: string): void {
    const list = this.tabs();
    const index = list.findIndex((t) => t.id === id);
    if (index < 0) {
      return;
    }
    const rest = list.filter((t) => t.id !== id);
    this.tabs.set(rest);
    if (this.activeId() === id) {
      this.activeId.set(rest[Math.max(0, index - 1)]?.id ?? null);
    }
  }

  /** Goes to the next (or previous, with a negative step) tab, wrapping around. */
  cycle(step: 1 | -1): void {
    const list = this.tabs();
    if (list.length < 2) {
      return;
    }
    const index = list.findIndex((t) => t.id === this.activeId());
    this.activeId.set(list[(index + step + list.length) % list.length]!.id);
  }

  /** Puts a tab at a position, clamped to the list. The current tab does not change. */
  move(id: string, index: number): void {
    const list = this.tabs();
    const moved = list.find((t) => t.id === id);
    if (!moved) {
      return;
    }
    const rest = list.filter((t) => t !== moved);
    const at = Math.max(0, Math.min(index, rest.length));
    this.tabs.set([...rest.slice(0, at), moved, ...rest.slice(at)]);
  }

  /** Moves the current tab one place right (or left, with a negative step); it stays put at the ends. */
  moveActive(step: 1 | -1): void {
    const id = this.activeId();
    if (id) {
      this.move(id, this.tabs().findIndex((t) => t.id === id) + step);
    }
  }

  rename(id: string, title: string): void {
    this.tabs.update((list) => list.map((t) => (t.id === id ? { ...t, title } : t)));
  }

  /** A new text, outside the plan until the author places it; the author is taken into it (D69). */
  async newText(): Promise<string | null> {
    const text = await this.notifier.attempt(() => this.api.createText({ attach: false }));
    if (!text) {
      return null;
    }
    this.fresh.add(text.id);
    this.project.touch();
    void this.bible.load();
    await this.open(text.id, text.title);
    return text.id;
  }

  /** Saves the body of a text. The state shows in the page; a failure becomes a notice and nothing is lost. */
  async save(id: string, body: string): Promise<boolean> {
    this.saveState.set('saving');
    const result = await this.notifier.attempt(() => this.api.saveText(id, body));
    this.saveState.set(result ? 'saved' : 'error');
    return result !== undefined;
  }

  /**
   * Deletes a text the author chose to remove, with its versions; its tab closes. When it was the current one,
   * `successor` becomes current, or none.
   */
  async remove(id: string, successor: OpenTab | null = null): Promise<boolean> {
    if (this.activeId() === id) {
      await this.hooks?.flush();
    }
    this.removed.add(id);
    if (!(await this.destroy(id, successor))) {
      this.removed.delete(id);
      return false;
    }
    void this.bible.load();
    return true;
  }

  /**
   * "Reapply the typography profile" (T14): converts what was pasted or dictated. The pending edits are saved first,
   * a version is recorded before the change, and the editor shows the result.
   */
  async reapplyProfile(): Promise<void> {
    const id = this.activeId();
    if (!id) {
      return;
    }
    await this.hooks?.flush();
    const result = await this.notifier.attempt(() => this.api.applyProfileToText(id));
    if (!result) {
      return;
    }
    if (result.changed) {
      await this.hooks?.reload();
      this.notifier.info('writing.profile.applied');
    } else {
      this.notifier.info('writing.profile.unchanged');
    }
  }

  /**
   * The author leaves the text: its prose is recorded as a version (D72). A new text in which nothing was written
   * is not kept.
   */
  async leave(id: string): Promise<void> {
    if (this.removed.has(id)) {
      return;
    }
    if (this.fresh.has(id) && (await this.discardIfEmpty(id))) {
      return;
    }
    this.fresh.delete(id);
    await this.notifier.attempt(() => this.api.recordTextVersion(id));
  }

  private async discardIfEmpty(id: string): Promise<boolean> {
    const text = await this.getText(id);
    const summary = (await this.listTexts()).find((t) => t.id === id);
    if (!text || !summary || summary.placed || !isBlank(text)) {
      return false;
    }
    this.removed.add(id);
    return this.destroy(id);
  }

  private async destroy(id: string, successor?: OpenTab | null): Promise<boolean> {
    const deleted = await this.notifier.attempt(() => this.api.deleteText(id).then(() => true));
    if (!deleted) {
      this.removed.delete(id);
      return false;
    }
    this.fresh.delete(id);
    const wasCurrent = this.activeId() === id;
    this.close(id);
    if (wasCurrent && successor !== undefined) {
      this.activeId.set(null);
      // Synchronous with a known title: the tab the closing picked is never shown.
      if (successor) void this.open(successor.id, successor.title);
    }
    this.project.touch();
    return true;
  }

  /**
   * Opens what is linked to a text in the sheet panel (D53): its place, its characters, the sheets that list it
   * as an appearance, and the sheets its prose links to.
   */
  async showContext(textId: string, linkedSheetIds: readonly string[] = []): Promise<void> {
    const ids = await this.panel.showForText(textId);
    const known = this.bible.byId();
    const extra = linkedSheetIds.filter((id) => known.has(id) && !ids.includes(id));
    if (extra.length > 0) {
      this.panel.setAutomatic([...ids, ...extra], textId);
    }
  }

  async getText(id: string): Promise<WyonText | undefined> {
    return this.notifier.attempt(() => this.api.getText(id));
  }

  async listTexts(): Promise<readonly TextSummary[]> {
    return (await this.notifier.attempt(() => this.api.listTexts())) ?? [];
  }

  private async titleOf(id: string): Promise<string | undefined> {
    const text = await this.getText(id);
    return text?.title;
  }
}


/** True when the author gave the text nothing: no title, no prose, no detail. */
function isBlank(text: WyonText): boolean {
  const written = [text.title, text.body, text.label, text.status, text.summary, text.objective, text.stakes, text.location, text.date];
  const listed = [text.characters, text.tags, text.after, text.before, text.sameTime];
  return written.every((value) => !value?.trim()) && listed.every((list) => list.length === 0);
}
