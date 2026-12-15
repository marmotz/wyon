import { countWordsIn } from '../body';
import { findWeakWords, wordSpans } from './repetitions';

/**
 * Built-in writing tips (assistance.md): content written in advance, shown at the right moment. This module only
 * decides WHICH tip applies to a text; the wording lives in the language packs under `tip.<id>.title` and
 * `tip.<id>.body`. No AI, no correction: a tip points, the author decides.
 */
export const TIP_IDS = [
  'long-sentences',
  'short-sentences',
  'long-paragraph',
  'dialogue-run',
  'no-dialogue',
  'repeated-openers',
  'adverbs',
  'fillers',
] as const;
export type TipId = (typeof TIP_IDS)[number];

export interface WritingTip {
  readonly id: TipId;
  /** Index of the first paragraph concerned, when the tip is about a place in the text. */
  readonly paragraph?: number;
}

const DIALOGUE_START = /^\s*[—–«“"-]/u;
const SENTENCE_END = /[.!?…]+(?=\s|$)/u;

export function isDialogueParagraph(paragraph: string): boolean {
  return DIALOGUE_START.test(paragraph);
}

const sentencesOf = (paragraph: string): string[] => paragraph.split(new RegExp(SENTENCE_END, 'gu')).map((s) => s.trim()).filter((s) => /[\p{L}\p{N}]/u.test(s));

/**
 * Tips that apply to a text. `text` is plain prose, one paragraph per line. A text too short to judge gets none.
 */
export function suggestTips(text: string, language?: string): WritingTip[] {
  const paragraphs = text.split('\n').filter((p) => p.trim() !== '');
  const words = countWordsIn(text);
  if (words < 80) {
    return [];
  }
  const tips: WritingTip[] = [];
  const sentences = paragraphs.flatMap(sentencesOf);
  const lengths = sentences.map(countWordsIn);
  const average = lengths.length === 0 ? 0 : lengths.reduce((a, b) => a + b, 0) / lengths.length;
  if (lengths.length >= 3 && average >= 25) tips.push({ id: 'long-sentences' });
  if (lengths.length >= 8 && average <= 6) tips.push({ id: 'short-sentences' });

  const long = paragraphs.findIndex((p) => countWordsIn(p) >= 180);
  if (long >= 0) tips.push({ id: 'long-paragraph', paragraph: long });

  let run = 0;
  let runStart = 0;
  let dialogueRun = -1;
  paragraphs.forEach((p, i) => {
    if (isDialogueParagraph(p)) {
      if (run === 0) runStart = i;
      run++;
      if (run === 4 && dialogueRun < 0) dialogueRun = runStart;
    } else {
      run = 0;
    }
  });
  if (dialogueRun >= 0) tips.push({ id: 'dialogue-run', paragraph: dialogueRun });
  if (words >= 600 && !paragraphs.some(isDialogueParagraph)) tips.push({ id: 'no-dialogue' });

  const openers = paragraphs.flatMap((p) => sentencesOf(p).map((s) => wordSpans(s)[0]?.word.toLocaleLowerCase() ?? ''));
  for (let i = 0; i + 2 < openers.length; i++) {
    const opener = openers[i]!;
    if (opener.length > 1 && opener === openers[i + 1] && opener === openers[i + 2]) {
      tips.push({ id: 'repeated-openers' });
      break;
    }
  }

  const weak = findWeakWords(text, language);
  if (weak.filter((w) => w.kind === 'adverb').length / words >= 0.04) tips.push({ id: 'adverbs' });
  if (weak.filter((w) => w.kind === 'filler').length / words >= 0.02) tips.push({ id: 'fillers' });
  return tips;
}
