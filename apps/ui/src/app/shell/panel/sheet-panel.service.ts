import { Service, computed, inject, signal } from '@angular/core';
import { BibleStore } from '../../bible/bible-store';
import { WYON_API } from '../../core/api/wyon-api';
import { Notifier } from '../../core/util/notifier';
import { ExpandedCards } from './expanded-cards';

export interface PanelEntry {
  readonly id: string;
  /** `auto` entries come with the context (the open text); `manual` ones were opened by the author. */
  readonly origin: 'auto' | 'manual';
  /** A pinned sheet stays when the context changes (D54). */
  readonly pinned: boolean;
  readonly collapsed: boolean;
}

/**
 * The sheet panel contract (sheet-panel.md). The panel is a service plus the `<wyon-sheet-panel>` component:
 *
 * - the editor calls `showForText(textId)` (or `setAutomatic(ids, context)`) when a text opens: everything
 *   linked to it appears at once (D53);
 * - the author keeps the hand (D54): `open`, `close`, `togglePin`, `toggleCollapse`, `moveTo`;
 * - a card is folded by default, and its sheet remembers whether the author unfolded it;
 * - "the automatic proposes, the author disposes": a sheet the author closed stays closed until the context changes.
 */
@Service()
export class SheetPanelService {
  private readonly api = inject(WYON_API);
  private readonly bible = inject(BibleStore);
  private readonly notifier = inject(Notifier);
  private readonly expandedCards = inject(ExpandedCards);

  readonly entries = signal<readonly PanelEntry[]>([]);
  /** Whether the panel is shown in the layout. */
  readonly visible = signal(false);
  readonly context = signal<string | null>(null);
  /** The sheet just opened by hand, until the panel has scrolled to its card. A new object at each opening. */
  readonly toReveal = signal<{ readonly id: string } | null>(null);
  private readonly dismissed = new Set<string>();

  readonly count = computed(() => this.entries().length);

  show(): void {
    this.visible.set(true);
  }

  hide(): void {
    this.visible.set(false);
  }

  toggle(): void {
    this.visible.update((v) => !v);
  }

  /**
   * Opens a sheet by hand, or promotes an automatic one to manual so it survives the next context.
   * Asking again for a card already there unfolds it.
   */
  open(id: string): void {
    this.dismissed.delete(id);
    if (this.entries().some((e) => e.id === id)) {
      this.expandedCards.set([id], true);
      this.patch(id, (e) => ({ ...e, origin: 'manual', collapsed: false }));
    } else {
      this.entries.update((list) => [...list, { id, origin: 'manual' as const, pinned: false, collapsed: !this.expandedCards.has(id) }]);
    }
    this.visible.set(true);
    this.toReveal.set({ id });
  }

  close(id: string): void {
    const entry = this.entries().find((e) => e.id === id);
    if (entry?.origin === 'auto') {
      this.dismissed.add(id);
    }
    this.entries.update((list) => list.filter((e) => e.id !== id));
  }

  togglePin(id: string): void {
    this.patch(id, (e) => ({ ...e, pinned: !e.pinned }));
  }

  toggleCollapse(id: string): void {
    this.patch(id, (e) => {
      this.expandedCards.set([id], e.collapsed);
      return { ...e, collapsed: !e.collapsed };
    });
  }

  /** True when at least one card is open (so the global toggle would fold them). */
  readonly anyExpanded = computed(() => this.entries().some((e) => !e.collapsed));

  /** Folds every card when one is open, else unfolds them all. */
  toggleAll(): void {
    const collapsed = this.anyExpanded();
    this.expandedCards.set(this.entries().map((e) => e.id), !collapsed);
    this.entries.update((list) => list.map((e) => ({ ...e, collapsed })));
  }

  /** Moves an entry next to `targetId`. Same or unknown target: nothing changes. */
  moveTo(id: string, targetId: string, edge: 'before' | 'after'): void {
    if (id === targetId) {
      return;
    }
    this.entries.update((list) => {
      const moved = list.find((e) => e.id === id);
      if (!moved || !list.some((e) => e.id === targetId)) {
        return list;
      }
      const rest = list.filter((e) => e.id !== id);
      const at = rest.findIndex((e) => e.id === targetId) + (edge === 'after' ? 1 : 0);
      return [...rest.slice(0, at), moved, ...rest.slice(at)];
    });
  }

  /**
   * Replaces the automatic entries by `ids`. Manual and pinned entries stay; a sheet the author closed
   * for this same `context` is not reopened. Opens the panel when something appears.
   */
  setAutomatic(ids: readonly string[], context: string | null = null): void {
    if (context !== this.context()) {
      this.dismissed.clear();
      this.context.set(context);
    }
    this.entries.update((list) => {
      // Entries stay where the author put them: a wanted automatic entry keeps its place and its state
      // (order, collapsed); only the ones that just appeared are appended.
      const wanted = new Set(ids);
      const stay = list.filter((e) => e.origin === 'manual' || e.pinned || (wanted.has(e.id) && !this.dismissed.has(e.id)));
      const known = new Set(stay.map((e) => e.id));
      const fresh = ids
        .filter((id) => !known.has(id) && !this.dismissed.has(id))
        .map((id) => ({ id, origin: 'auto' as const, pinned: false, collapsed: !this.expandedCards.has(id) }));
      return [...stay, ...fresh];
    });
    if (ids.length > 0) {
      this.visible.set(true);
    }
  }

  /** Context left (no text open): only automatic, unpinned entries go. */
  clearAutomatic(): void {
    this.setAutomatic([], null);
  }

  /**
   * Opens what is linked to a text: its place, its characters, and the sheets that list it as an
   * appearance, planned ones included (D41, D53).
   */
  async showForText(textId: string): Promise<readonly string[]> {
    const text = await this.notifier.attempt(() => this.api.getText(textId));
    if (!text) {
      return [];
    }
    if (!this.bible.loaded()) {
      await this.bible.load();
    }
    await this.bible.loadAllDetails();
    const ids = new Set<string>();
    if (text.location) ids.add(text.location);
    for (const id of text.characters) ids.add(id);
    for (const sheet of Object.values(this.bible.details())) {
      if (sheet.appearances.some((a) => a.text === textId)) ids.add(sheet.id);
    }
    const known = this.bible.byId();
    const result = [...ids].filter((id) => known.has(id));
    this.setAutomatic(result, textId);
    return result;
  }

  /** Shows the sheets linked to a sheet (either direction) in the panel, without forcing it open. */
  async showForSheet(sheetId: string): Promise<readonly string[]> {
    if (!this.bible.loaded()) {
      await this.bible.load();
    }
    await this.bible.loadAllDetails();
    const known = this.bible.byId();
    const ids = new Set<string>();
    for (const link of this.bible.links()) {
      if (link.a === sheetId) ids.add(link.b);
      if (link.b === sheetId) ids.add(link.a);
    }
    const result = [...ids].filter((id) => known.has(id));
    const wasVisible = this.visible();
    this.setAutomatic(result, sheetId);
    this.visible.set(wasVisible);
    return result;
  }

  private patch(id: string, change: (entry: PanelEntry) => PanelEntry): void {
    this.entries.update((list) => list.map((e) => (e.id === id ? change(e) : e)));
  }
}
