import { Service, computed, signal } from '@angular/core';
import { Card, CardType, EMPTY_FILTERS, Filters, Link, Position } from './card.model';
import { generateSampleData } from './sample-data';

export const POSITIONS_STORAGE_KEY = 'wyon.link-map.positions';

/** Sample size for stress tests: `?cards=1000` (links are 1.5 times the cards). */
function requestedCardCount(): number {
  const value = Number(new URLSearchParams(globalThis.location?.search ?? '').get('cards'));
  return Number.isInteger(value) && value > 0 ? value : 200;
}

/** Pure filter, exported so it can be tested without Angular. */
export function filterCards(cards: readonly Card[], links: readonly Link[], filters: Filters): Card[] {
  const needle = filters.text.trim().toLowerCase();
  let neighbours: Set<string> | null = null;

  if (filters.linkedTo) {
    const center = filters.linkedTo;
    neighbours = new Set([center]);
    for (const link of links) {
      if (link.source === center) {
        neighbours.add(link.target);
      } else if (link.target === center) {
        neighbours.add(link.source);
      }
    }
  }

  return cards.filter(
    (card) =>
      (filters.types.size === 0 || filters.types.has(card.type)) &&
      (needle === '' || card.title.toLowerCase().includes(needle)) &&
      (neighbours === null || neighbours.has(card.id)),
  );
}

@Service()
export class LinkMapStore {
  private readonly cardCount = requestedCardCount();
  private readonly storageKey =
    this.cardCount === 200 ? POSITIONS_STORAGE_KEY : `${POSITIONS_STORAGE_KEY}.${this.cardCount}`;
  private readonly sample = generateSampleData(this.cardCount, Math.round(this.cardCount * 1.5));

  readonly cards = signal<readonly Card[]>(this.sample.cards);
  readonly links = signal<readonly Link[]>(this.sample.links);
  readonly filters = signal<Filters>(EMPTY_FILTERS);

  /** Positions come from storage first, then from the sample layout. */
  readonly positions = signal<Readonly<Record<string, Position>>>(this.loadPositions());

  readonly visibleCards = computed(() => filterCards(this.cards(), this.links(), this.filters()));
  readonly visibleCardIds = computed(() => new Set(this.visibleCards().map((card) => card.id)));
  readonly visibleLinks = computed(() => {
    const ids = this.visibleCardIds();
    return this.links().filter((link) => ids.has(link.source) && ids.has(link.target));
  });

  toggleType(type: CardType): void {
    this.filters.update((filters) => {
      const types = new Set(filters.types);
      if (!types.delete(type)) {
        types.add(type);
      }
      return { ...filters, types };
    });
  }

  setText(text: string): void {
    this.filters.update((filters) => ({ ...filters, text }));
  }

  setLinkedTo(cardId: string | null): void {
    this.filters.update((filters) => ({ ...filters, linkedTo: cardId }));
  }

  resetFilters(): void {
    this.filters.set(EMPTY_FILTERS);
  }

  addLink(source: string, target: string): Link | null {
    if (source === target) {
      return null;
    }
    const exists = this.links().some(
      (link) =>
        (link.source === source && link.target === target) ||
        (link.source === target && link.target === source),
    );
    if (exists) {
      return null;
    }
    const link: Link = { id: `link-${crypto.randomUUID()}`, source, target };
    this.links.update((links) => [...links, link]);
    return link;
  }

  removeLink(linkId: string): void {
    this.links.update((links) => links.filter((link) => link.id !== linkId));
  }

  /** Records new positions and persists them. */
  movePositions(moved: Record<string, Position>): void {
    this.positions.update((positions) => ({ ...positions, ...moved }));
    this.savePositions();
  }

  private savePositions(): void {
    localStorage.setItem(this.storageKey, JSON.stringify(this.positions()));
  }

  private loadPositions(): Record<string, Position> {
    try {
      const raw = localStorage.getItem(this.storageKey);
      if (raw) {
        return { ...this.sample.positions, ...(JSON.parse(raw) as Record<string, Position>) };
      }
    } catch {
      // Corrupted storage: fall back to the sample layout.
    }
    return this.sample.positions;
  }
}
