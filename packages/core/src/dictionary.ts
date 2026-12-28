import { WyonError } from './errors';
import type { ProjectStore } from './ports';

/**
 * Personal spelling dictionary: one word per line, sorted, without duplicates. The same file name at the
 * root of a project (words of that work) and in the application's data folder (global words). Optional.
 */
export const DICTIONARY_FILE = 'dictionary.txt';

/** Words of the dictionary of `store`; a hand-edited file is cleaned on reading. A missing file gives none. */
export async function readDictionary(store: ProjectStore): Promise<string[]> {
  if (!(await store.exists(DICTIONARY_FILE))) return [];
  const lines = (await store.read(DICTIONARY_FILE)).split('\n').map((line) => line.trim());
  return [...new Set(lines.filter((line) => line !== ''))].sort();
}

/** Adds a word and returns the resulting list. Nothing is written when the word is already there. */
export async function addToDictionary(store: ProjectStore, word: string): Promise<string[]> {
  const added = typeof word === 'string' ? word.trim() : '';
  if (added === '' || /\s/.test(added)) throw new WyonError('invalid', 'a dictionary word is one word, without spaces');
  const words = await readDictionary(store);
  if (words.includes(added)) return words;
  const next = [...words, added].sort();
  await store.write(DICTIONARY_FILE, `${next.join('\n')}\n`);
  return next;
}
