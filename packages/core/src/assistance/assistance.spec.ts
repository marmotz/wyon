import { describe, expect, it } from 'vitest';
import { analyseWriting, findRepetitions, findWeakWords, normaliseWord, suggestTips, wordSpans, writingLanguage } from './index';

describe('writingLanguage', () => {
  it('maps a code to its family', () => {
    expect(['fr', 'fr-CA', 'en-GB', 'en-US', 'de', undefined].map(writingLanguage)).toEqual(['fr', 'fr', 'en', 'en', 'other', 'other']);
  });
});

describe('wordSpans', () => {
  it('gives the offsets of each word and splits elisions and hyphens', () => {
    const text = "l'ami dit-il";
    expect(wordSpans(text).map((s) => text.slice(s.start, s.end))).toEqual(['l', 'ami', 'dit', 'il']);
  });
});

describe('findRepetitions', () => {
  it('flags a word that comes back close to itself, with every occurrence', () => {
    const text = 'La route était longue. Sur la route, un chien. Encore la route.';
    const [rep] = findRepetitions(text, { language: 'fr' });
    expect(rep?.key).toBe('route');
    expect(rep?.occurrences.map((o) => text.slice(o.start, o.end))).toEqual(['route', 'route', 'route']);
  });

  it('ignores a word that comes back far away, short words and common words', () => {
    const filler = Array.from({ length: 60 }, (_, i) => `mot${String.fromCharCode(97 + (i % 26))}${i}`).join(' ');
    expect(findRepetitions(`maison ${filler} maison`, { window: 40 })).toEqual([]);
    expect(findRepetitions('un un un de de de', {})).toEqual([]);
    expect(findRepetitions('avec avec dans dans', { language: 'fr' })).toEqual([]);
  });

  it('folds the plural and the case', () => {
    expect(normaliseWord('Ombres')).toBe('ombre');
    expect(findRepetitions('Une ombre. Des ombres.')[0]?.occurrences).toHaveLength(2);
  });

  it('does not count numbers and sorts the most frequent first', () => {
    const reps = findRepetitions('2024 2024 vent vent pluie pluie pluie');
    expect(reps.map((r) => r.key)).toEqual(['pluie', 'vent']);
  });

  it('is linear enough for a long text', () => {
    const text = Array.from({ length: 30000 }, (_, i) => `w${i % 997}x`).join(' ');
    const start = Date.now();
    findRepetitions(text);
    expect(Date.now() - start).toBeLessThan(1500);
  });
});

describe('findWeakWords', () => {
  it('finds fillers and adverbs in French, not words that merely end in -ment', () => {
    const hits = findWeakWords('Il était très fatigué et marchait lentement vers le moment du vêtement.', 'fr');
    expect(hits.map((h) => [h.word, h.kind])).toEqual([
      ['très', 'filler'],
      ['lentement', 'adverb'],
    ]);
  });

  it('finds fillers and adverbs in English, not family or only', () => {
    const hits = findWeakWords('She was really tired and walked slowly with her family, only once.', 'en-GB');
    expect(hits.map((h) => h.word)).toEqual(['really', 'slowly']);
  });

  it('flags nothing for a language without lists', () => {
    expect(findWeakWords('very slowly', 'de')).toEqual([]);
  });
});

const long = (sentence: string, times: number): string => Array.from({ length: times }, () => sentence).join(' ');

describe('suggestTips', () => {
  it('gives nothing for a text too short to judge', () => {
    expect(suggestTips('Short text.')).toEqual([]);
  });

  it('suggests breaking up long sentences', () => {
    const sentence = `${Array.from({ length: 30 }, (_, i) => `mot${i}`).join(' ')}.`;
    expect(suggestTips(long(sentence, 4)).map((t) => t.id)).toContain('long-sentences');
  });

  it('suggests more rhythm when every sentence is very short', () => {
    expect(suggestTips(long('Il rit. Elle part. On court.', 30)).map((t) => t.id)).toContain('short-sentences');
  });

  it('points at a very long paragraph and says which one', () => {
    const text = `Court paragraphe.\n${long('Une phrase moyenne qui continue encore un peu.', 30)}`;
    expect(suggestTips(text).find((t) => t.id === 'long-paragraph')).toEqual({ id: 'long-paragraph', paragraph: 1 });
  });

  it('notices four lines of dialogue in a row, and a long text without any dialogue', () => {
    const talk = ['— Un.', '— Deux.', '— Trois.', '— Quatre.'].join('\n');
    const tips = suggestTips(`${talk}\n${long('Le vent soufflait sur la plaine, calme et froid.', 12)}`).map((t) => t.id);
    expect(tips).toContain('dialogue-run');
    expect(tips).not.toContain('no-dialogue');
    const narration = Array.from({ length: 100 }, (_, i) => `Le ciel ${i} change. La mer ${i} reste.`).join('\n');
    expect(suggestTips(narration).map((t) => t.id)).toContain('no-dialogue');
  });

  it('notices three sentences that start the same way', () => {
    const text = `Il marchait. Il pensait. Il riait. ${long('Quelque chose arrivait enfin au village.', 20)}`;
    expect(suggestTips(text).map((t) => t.id)).toContain('repeated-openers');
  });

  it('notices many adverbs and many fillers', () => {
    const adverbs = suggestTips(long('Il parlait lentement, marchait doucement, riait bruyamment.', 20), 'fr').map((t) => t.id);
    expect(adverbs).toContain('adverbs');
    const fillers = suggestTips(long('C est très bien et vraiment beau, assez calme.', 20), 'fr').map((t) => t.id);
    expect(fillers).toContain('fillers');
  });

  it('gives no tip to a balanced text', () => {
    const text = Array.from({ length: 12 }, (_, i) => `Marie ouvrit lentement la lourde porte du couloir numéro ${i}. Dehors, la rue dormait sous la pluie fine du soir. — Qui est là, demanda-t-elle en reculant d'un pas.`).join('\n');
    expect(suggestTips(text, 'fr')).toEqual([]);
  });
});

describe('analyseWriting', () => {
  it('bundles words, repetitions, weak words and tips', () => {
    const result = analyseWriting('La route. La route. Très long.', { language: 'fr' });
    expect(result.words).toBe(6);
    expect(result.repetitions[0]?.key).toBe('route');
    expect(result.weakWords.map((w) => w.word)).toEqual(['Très']);
    expect(result.tips).toEqual([]);
  });
});
