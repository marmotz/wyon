import { Service, computed, inject, signal } from '@angular/core';
import type { SheetSummary } from '@wyon/core';
import { BibleStore, linkKey, type SheetLinkView } from '../bible-store';
import { ProjectState } from '../../core/project/project-state';

export interface Position {
  readonly x: number;
  readonly y: number;
}

export interface MapCard {
  readonly id: string;
  readonly title: string;
  readonly type: string;
  readonly avatar?: SheetSummary['avatar'];
}

export interface MapLink {
  readonly id: string;
  readonly source: string;
  readonly target: string;
  readonly label: string;
}

export interface MapFilters {
  readonly types: ReadonlySet<string>;
  readonly text: string;
  /** Show only this card and what is linked to it (D65). */
  readonly linkedTo: string | null;
}

export const EMPTY_FILTERS: MapFilters = { types: new Set(), text: '', linkedTo: null };
export const POSITIONS_KEY_PREFIX = 'wyon.link-map.positions.';

/** Cell of the default grid: a card and the room around it for its lines. */
const CARD_WIDTH = 270;
const CARD_HEIGHT = 150;

/** Pure filter (D65): by type, by title text, by neighbourhood of a card. */
export function filterCards(cards: readonly MapCard[], links: readonly MapLink[], filters: MapFilters): MapCard[] {
  const needle = filters.text.trim().toLowerCase();
  let neighbours: Set<string> | null = null;
  if (filters.linkedTo) {
    const center = filters.linkedTo;
    neighbours = new Set([center]);
    for (const link of links) {
      if (link.source === center) neighbours.add(link.target);
      else if (link.target === center) neighbours.add(link.source);
    }
  }
  return cards.filter(
    (card) =>
      (filters.types.size === 0 || filters.types.has(card.type)) &&
      (needle === '' || card.title.toLowerCase().includes(needle)) &&
      (neighbours === null || neighbours.has(card.id)),
  );
}

/** Grid placement for cards that have no remembered position. */
export function defaultPositions(ids: readonly string[]): Record<string, Position> {
  const columns = Math.max(1, Math.ceil(Math.sqrt(ids.length)));
  return Object.fromEntries(ids.map((id, i) => [id, { x: (i % columns) * CARD_WIDTH, y: Math.floor(i / columns) * CARD_HEIGHT }]));
}

/**
 * State of the link map: every sheet is a card, links are lines. Positions are remembered per project in the
 * browser storage until the project files can hold them.
 */
@Service()
export class LinkMapStore {
  private readonly bible = inject(BibleStore);
  private readonly project = inject(ProjectState);

  readonly filters = signal<MapFilters>(EMPTY_FILTERS);
  readonly selectedId = signal<string | null>(null);
  private readonly remembered = signal<Readonly<Record<string, Position>>>({});
  private loadedFolder: string | null = null;

  readonly cards = computed<MapCard[]>(() => this.bible.sheets().map((s) => ({ id: s.id, title: s.title || s.id, type: s.type, avatar: s.avatar })));
  readonly links = computed<MapLink[]>(() =>
    this.bible.links().map((l: SheetLinkView) => ({ id: l.key, source: l.a, target: l.b, label: [l.labelA, l.labelB].filter(Boolean).join(' / ') })),
  );
  readonly positions = computed<Readonly<Record<string, Position>>>(() => ({
    ...defaultPositions(this.cards().map((c) => c.id)),
    ...this.remembered(),
  }));

  readonly visibleCards = computed(() => filterCards(this.cards(), this.links(), this.filters()));
  readonly visibleLinks = computed(() => {
    const ids = new Set(this.visibleCards().map((c) => c.id));
    return this.links().filter((l) => ids.has(l.source) && ids.has(l.target));
  });
  readonly selected = computed(() => this.cards().find((c) => c.id === this.selectedId()) ?? null);
  /** Links of the selected card, with the card on the other end. */
  readonly selectedLinks = computed(() => {
    const id = this.selectedId();
    return this.links()
      .filter((l) => l.source === id || l.target === id)
      .map((l) => ({ ...l, otherId: l.source === id ? l.target : l.source }));
  });

  /** Loads every sheet with its links, and the remembered positions of the open project. */
  async load(): Promise<void> {
    this.restorePositions();
    await this.bible.load(true);
  }

  toggleType(type: string): void {
    this.filters.update((f) => {
      const types = new Set(f.types);
      if (!types.delete(type)) types.add(type);
      return { ...f, types };
    });
  }

  setText(text: string): void {
    this.filters.update((f) => ({ ...f, text }));
  }

  setLinkedTo(id: string | null): void {
    this.filters.update((f) => ({ ...f, linkedTo: id }));
  }

  resetFilters(): void {
    this.filters.set(EMPTY_FILTERS);
  }

  select(id: string | null): void {
    this.selectedId.set(id);
  }

  hasLink(a: string, b: string): boolean {
    const key = linkKey(a, b);
    return this.links().some((l) => l.id === key);
  }

  /** A line drawn between two cards (D60). Returns false when it already exists or joins a card to itself. */
  async connect(a: string, b: string): Promise<boolean> {
    if (a === b || this.hasLink(a, b)) {
      return false;
    }
    return this.bible.link(a, b);
  }

  async disconnect(a: string, b: string): Promise<boolean> {
    return this.bible.unlink(a, b);
  }

  movePositions(moved: Readonly<Record<string, Position>>): void {
    this.remembered.update((p) => ({ ...p, ...moved }));
    try {
      globalThis.localStorage?.setItem(this.storageKey(), JSON.stringify(this.remembered()));
    } catch {
      // Storage full or unavailable: positions are simply not remembered.
    }
  }

  private storageKey(): string {
    return `${POSITIONS_KEY_PREFIX}${this.project.project()?.folder ?? ''}`;
  }

  private restorePositions(): void {
    const folder = this.project.project()?.folder ?? '';
    if (this.loadedFolder === folder) {
      return;
    }
    this.loadedFolder = folder;
    try {
      const raw = globalThis.localStorage?.getItem(this.storageKey());
      this.remembered.set(raw ? (JSON.parse(raw) as Record<string, Position>) : {});
    } catch {
      this.remembered.set({});
    }
  }
}
