const ALPHABET = '0123456789abcdefghjkmnpqrstvwxyz'; // Crockford base 32: no i, l, o, u.
const LENGTH = 12;

type RandomSource = { getRandomValues?(array: Uint8Array): Uint8Array };

/** Random identifier (T40: identifiers are random so two authors never collide), 12 base-32 characters. */
export function randomId(): string {
  const bytes = new Uint8Array(LENGTH);
  const source = (globalThis as { crypto?: RandomSource }).crypto;
  if (source?.getRandomValues) {
    source.getRandomValues(bytes);
  } else {
    for (let i = 0; i < LENGTH; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => ALPHABET[b % 32]).join('');
}

/** An identifier that is not in `taken`. */
export function freshId(taken: ReadonlySet<string>, generate: () => string = randomId): string {
  for (let attempt = 0; attempt < 100; attempt++) {
    const id = generate();
    if (!taken.has(id)) {
      return id;
    }
  }
  throw new Error('cannot generate a free identifier');
}
