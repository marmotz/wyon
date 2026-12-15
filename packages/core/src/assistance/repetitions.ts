import { ADVERB_SUFFIX, NOT_ADVERBS, STOP_WORDS, WEAK_WORDS, writingLanguage } from './words';

/** A word found in a text, with its place in that text (character offsets, end exclusive). */
export interface WordSpan {
  readonly word: string;
  readonly start: number;
  readonly end: number;
}

/** A word that comes back too close to itself. */
export interface Repetition {
  /** Normalised form (lower case, plural folded). */
  readonly key: string;
  /** Occurrences that have another one within the window, in text order. */
  readonly occurrences: readonly WordSpan[];
}

export interface RepetitionOptions {
  /** Language of the text (BCP 47), to pick the lists of common words. */
  readonly language?: string;
  /** Two occurrences closer than this many words count as a repetition. Default 40. */
  readonly window?: number;
  /** Shortest word looked at. Default 4. */
  readonly minLength?: number;
}

const WORD = /[\p{L}\p{N}]+/gu;

/** Words of a plain text with their offsets. An apostrophe or a hyphen separates two words (`l'ami`, `dit-il`). */
export function wordSpans(text: string): WordSpan[] {
  return [...text.matchAll(WORD)].map((m) => ({ word: m[0], start: m.index, end: m.index + m[0].length }));
}

/** Lower case, plural `s` folded, so "ombre" and "ombres" are the same word. */
export function normaliseWord(word: string): string {
  const lower = word.toLocaleLowerCase();
  return lower.length > 4 && lower.endsWith('s') ? lower.slice(0, -1) : lower;
}

/**
 * Words that come back within a short distance (analysis of proximity). Common words are skipped. Pure and
 * linear in the length of the text. The aid only points, the author decides (assistance.md).
 */
export function findRepetitions(text: string, options: RepetitionOptions = {}): Repetition[] {
  const window = options.window ?? 40;
  const minLength = options.minLength ?? 4;
  const stop = STOP_WORDS[writingLanguage(options.language)];
  const byKey = new Map<string, { index: number; span: WordSpan }[]>();
  wordSpans(text).forEach((span, index) => {
    if (span.word.length < minLength || /^\p{N}+$/u.test(span.word)) return;
    const key = normaliseWord(span.word);
    if (stop.has(key) || stop.has(span.word.toLocaleLowerCase())) return;
    const list = byKey.get(key);
    if (list) list.push({ index, span });
    else byKey.set(key, [{ index, span }]);
  });
  const found: Repetition[] = [];
  for (const [key, list] of byKey) {
    if (list.length < 2) continue;
    const close = list.filter((item, i) => {
      const before = list[i - 1];
      const after = list[i + 1];
      return (before !== undefined && item.index - before.index <= window) || (after !== undefined && after.index - item.index <= window);
    });
    if (close.length >= 2) {
      found.push({ key, occurrences: close.map((c) => c.span) });
    }
  }
  return found.sort((a, b) => b.occurrences.length - a.occurrences.length || a.occurrences[0]!.start - b.occurrences[0]!.start);
}

export type WeakKind = 'filler' | 'adverb';

export interface WeakWord extends WordSpan {
  readonly kind: WeakKind;
}

/** Fillers and adverbs of the language (lists per language, no list means nothing is flagged). */
export function findWeakWords(text: string, language?: string): WeakWord[] {
  const family = writingLanguage(language);
  const fillers = WEAK_WORDS[family];
  const notAdverbs = NOT_ADVERBS[family];
  const rule = ADVERB_SUFFIX[family];
  const hits: WeakWord[] = [];
  for (const span of wordSpans(text)) {
    const lower = span.word.toLocaleLowerCase();
    if (fillers.has(lower)) {
      hits.push({ ...span, kind: 'filler' });
    } else if (rule && lower.length >= rule.minLength && lower.endsWith(rule.suffix) && !notAdverbs.has(lower)) {
      hits.push({ ...span, kind: 'adverb' });
    }
  }
  return hits;
}
