export const CARD_TYPES = ['character', 'place', 'object', 'organization', 'event', 'idea'] as const;

export type CardType = (typeof CARD_TYPES)[number];

export interface Position {
  readonly x: number;
  readonly y: number;
}

export interface Card {
  readonly id: string;
  readonly title: string;
  readonly type: CardType;
}

export interface Link {
  readonly id: string;
  readonly source: string;
  readonly target: string;
}

export interface Filters {
  readonly types: ReadonlySet<CardType>;
  readonly text: string;
  readonly linkedTo: string | null;
}

export const EMPTY_FILTERS: Filters = { types: new Set(), text: '', linkedTo: null };
