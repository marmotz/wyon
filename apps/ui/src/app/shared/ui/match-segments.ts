/** Lower case without accents, the folding every search of the application shares. */
export const fold = (text: string): string =>
  text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export interface Segment {
  readonly text: string;
  readonly match: boolean;
}

/**
 * Splits `text` around the first place `query` matches, ignoring case and accents (the same folding as the
 * search itself), so the match can be drawn in bold. No match: one plain segment.
 */
export function matchSegments(text: string, query: string): Segment[] {
  const needle = fold(query).trim();
  if (needle === '') {
    return [{ text, match: false }];
  }
  // Fold char by char so a position in the folded text maps back to the original one.
  const origin: number[] = [];
  let folded = '';
  let at = 0;
  for (const char of text) {
    const f = fold(char);
    for (let i = 0; i < f.length; i++) {
      origin.push(at);
    }
    folded += f;
    at += char.length;
  }
  const start = folded.indexOf(needle);
  if (start === -1) {
    return [{ text, match: false }];
  }
  const from = origin[start]!;
  const last = origin[start + needle.length - 1]!;
  const to = last + (String.fromCodePoint(text.codePointAt(last)!).length);
  return [
    { text: text.slice(0, from), match: false },
    { text: text.slice(from, to), match: true },
    { text: text.slice(to), match: false },
  ].filter((s) => s.text !== '');
}
