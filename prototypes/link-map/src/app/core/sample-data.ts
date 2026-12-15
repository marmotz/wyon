import { CARD_TYPES, Card, Link, Position } from './card.model';

export interface SampleData {
  readonly cards: Card[];
  readonly links: Link[];
  readonly positions: Record<string, Position>;
}

const WORDS = [
  'Aria', 'Bastien', 'Cendre', 'Dune', 'Elwen', 'Falaise', 'Garance', 'Hivernal', 'Iris',
  'Jade', 'Kestrel', 'Lande', 'Mistral', 'Nacre', 'Orage', 'Pivoine', 'Quartz', 'Rivage',
  'Sylve', 'Tempête', 'Umbre', 'Vigie', 'Wyvern', 'Yeuse', 'Zéphyr',
];

/** Small deterministic PRNG so every run builds the same sample project. */
function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateSampleData(cardCount = 200, linkCount = 300, seed = 42): SampleData {
  const random = mulberry32(seed);
  const columns = Math.ceil(Math.sqrt(cardCount * 1.6));
  const cards: Card[] = [];
  const positions: Record<string, Position> = {};

  for (let i = 0; i < cardCount; i++) {
    const id = `card-${i}`;
    const type = CARD_TYPES[i % CARD_TYPES.length];
    cards.push({ id, type, title: `${WORDS[i % WORDS.length]} ${Math.floor(i / WORDS.length) + 1}` });
    positions[id] = { x: (i % columns) * 230, y: Math.floor(i / columns) * 130 };
  }

  const links: Link[] = [];
  const seen = new Set<string>();
  while (links.length < linkCount) {
    const a = Math.floor(random() * cardCount);
    const b = Math.floor(random() * cardCount);
    const key = a < b ? `${a}-${b}` : `${b}-${a}`;
    if (a === b || seen.has(key)) {
      continue;
    }
    seen.add(key);
    links.push({ id: `link-${links.length}`, source: `card-${a}`, target: `card-${b}` });
  }

  return { cards, links, positions };
}
