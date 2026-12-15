import { countWordsIn } from '../body';
import { findRepetitions, findWeakWords, type Repetition, type RepetitionOptions, type WeakWord } from './repetitions';
import { suggestTips, type WritingTip } from './tips';

export { findRepetitions, findWeakWords, normaliseWord, wordSpans, type Repetition, type RepetitionOptions, type WeakKind, type WeakWord, type WordSpan } from './repetitions';
export { TIP_IDS, isDialogueParagraph, suggestTips, type TipId, type WritingTip } from './tips';
export { writingLanguage, type WritingLanguage } from './words';

/** Everything the writing aids report about a text. */
export interface WritingAnalysis {
  readonly words: number;
  readonly repetitions: readonly Repetition[];
  readonly weakWords: readonly WeakWord[];
  readonly tips: readonly WritingTip[];
}

/** `text` is plain prose, one paragraph per line (no markup, no note definitions). */
export function analyseWriting(text: string, options: RepetitionOptions = {}): WritingAnalysis {
  return {
    words: countWordsIn(text),
    repetitions: findRepetitions(text, options),
    weakWords: findWeakWords(text, options.language),
    tips: suggestTips(text, options.language),
  };
}
