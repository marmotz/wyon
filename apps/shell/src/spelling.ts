import type { ContextMenuRequest } from '@wyon/core';

/**
 * What the window is told of a right click, from the parameters of Electron's `context-menu` event. Electron counts
 * the pointer in window pixels, the page in CSS pixels: they differ by the zoom factor.
 */
export function contextMenuRequest(
  params: { x: number; y: number; isEditable: boolean; misspelledWord: string; dictionarySuggestions: readonly string[] },
  zoomFactor: number,
): ContextMenuRequest {
  const word = params.isEditable ? params.misspelledWord : '';
  return {
    x: Math.round(params.x / zoomFactor),
    y: Math.round(params.y / zoomFactor),
    word,
    suggestions: word ? [...params.dictionarySuggestions] : [],
  };
}

/** The part of Electron's `app.commandLine` used here (replaced by a fake in tests). */
export interface CommandLine {
  appendSwitch(name: string, value?: string): void;
}

/**
 * Lets Chromium check text the author did not type. Since its user dictionary privacy measure, a field is only
 * checked if the pointer or the keyboard gave it the focus: the editor focuses itself on opening, so its text was
 * never underlined until retyped. The measure protects a dictionary from foreign web pages, which the application
 * never loads. To call before the application is ready.
 */
export function checkTextOnLoad(commandLine: CommandLine): void {
  commandLine.appendSwitch('enable-features', 'UnrestrictSpellingAndGrammarForTesting');
}

/** How long a window may take to load a dictionary the session says is ready. */
export const DICTIONARY_SETTLE_MS = 2000;

/**
 * Asks for the text to be checked again now that a dictionary is ready, then once more a little later: on Windows
 * a window gets the dictionary after the session announces it, and the first check finds nothing.
 */
export function recheckWhenSettled(recheck: () => void, later: (run: () => void, ms: number) => unknown = setTimeout): void {
  recheck();
  later(recheck, DICTIONARY_SETTLE_MS);
}

/** The part of an Electron `Session` the spell checker needs (replaced by a fake in tests). */
export interface SpellSession {
  readonly availableSpellCheckerLanguages: readonly string[];
  setSpellCheckerLanguages(languages: string[]): void;
  listWordsInSpellCheckerDictionary(): Promise<string[]>;
  addWordToSpellCheckerDictionary(word: string): boolean;
  removeWordFromSpellCheckerDictionary(word: string): boolean;
}

/** What the spell checker must apply: the language and the words of the focused window. */
export interface SpellingState {
  readonly language: string;
  readonly words: readonly string[];
}

export interface Spelling {
  /** Applies the current state to the session. Never rejects: spell checking is a convenience. */
  sync(): Promise<void>;
}

/**
 * Keeps the spell checker of the session, shared by every window, in step with `state`. The application owns the
 * word lists: whatever the session dictionary holds beyond them is removed. Calls run one at a time and each one
 * reads the state when it starts, so the last one always wins.
 */
export function createSpelling(session: SpellSession, state: () => Promise<SpellingState>): Spelling {
  let tail: Promise<void> = Promise.resolve();

  const apply = async (): Promise<void> => {
    const { language, words } = await state();
    // Electron throws on an unknown code; on macOS the system picks the language and the list is empty
    if (session.availableSpellCheckerLanguages.includes(language)) {
      session.setSpellCheckerLanguages([language]);
    }
    const wanted = new Set(words);
    const current = new Set(await session.listWordsInSpellCheckerDictionary());
    for (const word of current) {
      if (!wanted.has(word)) session.removeWordFromSpellCheckerDictionary(word);
    }
    for (const word of wanted) {
      if (!current.has(word)) session.addWordToSpellCheckerDictionary(word);
    }
  };

  return {
    sync() {
      tail = tail.then(apply).catch((error) => console.warn('cannot set up the spell checker', error));
      return tail;
    },
  };
}
