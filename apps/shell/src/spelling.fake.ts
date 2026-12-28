import type { SpellSession } from './spelling';

/** An in-memory spell checker session, recording the languages it was given. */
export function fakeSpellSession(initial: string[] = []) {
  const words = new Set(initial);
  const languages: string[][] = [];
  const session: SpellSession = {
    availableSpellCheckerLanguages: ['fr', 'en-GB', 'en-US'],
    setSpellCheckerLanguages: (codes) => void languages.push(codes),
    listWordsInSpellCheckerDictionary: async () => [...words],
    addWordToSpellCheckerDictionary: (word) => (words.add(word), true),
    removeWordFromSpellCheckerDictionary: (word) => words.delete(word),
  };
  return { session, languages, words: () => [...words].sort() };
}
