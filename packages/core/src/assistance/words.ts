/**
 * Word lists of the writing aids (assistance.md). Per language family; a language without a list simply
 * gets no weak-word or adverb marks. They will move into the language packs (T31, "later").
 */

export type WritingLanguage = 'fr' | 'en' | 'other';

/** Language family of a BCP 47 code: `fr`, `fr-CA` -> `fr`; `en-GB`, `en-US` -> `en`. */
export function writingLanguage(code: string | undefined): WritingLanguage {
  const base = (code ?? '').toLowerCase().split(/[-_]/)[0];
  return base === 'fr' ? 'fr' : base === 'en' ? 'en' : 'other';
}

const split = (list: string): ReadonlySet<string> => new Set(list.split(/\s+/).filter(Boolean));

/** Common words that are not worth flagging when they come back close together. */
export const STOP_WORDS: Readonly<Record<WritingLanguage, ReadonlySet<string>>> = {
  fr: split(
    'avec dans pour mais donc elle elles nous vous ils leur leurs cette cela celle celui ceux entre sans sous vers chez ' +
      'comme aussi encore alors être avoir fait faire dont quand puis très tout tous toute toutes même autre autres ' +
      'plus moins déjà jamais toujours depuis pendant après avant contre parce lorsque quoi quel quelle quels quelles ' +
      'sont était étaient sera seront avait avaient suis sommes êtes ainsi bien rien chaque ceci',
  ),
  en: split(
    'that this with from have were been they them their there then than what when where which while would could ' +
      'should about into over under after before also just very more most some such only other these those your ' +
      'will shall being does done each both even much many here said says',
  ),
  other: new Set<string>(),
};

/** Fillers that weaken a sentence. */
export const WEAK_WORDS: Readonly<Record<WritingLanguage, ReadonlySet<string>>> = {
  fr: split(
    'très vraiment assez plutôt tellement simplement soudain soudainement finalement apparemment ' +
      'littéralement complètement totalement presque quasiment juste chose choses',
  ),
  en: split(
    'very really quite rather just suddenly actually basically simply literally somewhat totally completely ' +
      'almost thing things stuff',
  ),
  other: new Set<string>(),
};

/** Words that end like an adverb without being one. */
export const NOT_ADVERBS: Readonly<Record<WritingLanguage, ReadonlySet<string>>> = {
  fr: split(
    'moment comment vêtement vêtements mouvement gouvernement appartement sentiment bâtiment document élément ' +
      'instrument argument événement sacrement tourment monument complément aliment ornement logement rassemblement ' +
      'ressentiment testament règlement jugement changement commencement ciment piment serment élément',
  ),
  en: split(
    'family only early likely lonely friendly lovely silly belly holy ugly reply apply supply july italy assembly ' +
      'ally lily jelly bully rally folly melancholy fly sly ply imply multiply butterfly anomaly',
  ),
  other: new Set<string>(),
};

/** Ending that marks an adverb in the language, and the shortest word it applies to. */
export const ADVERB_SUFFIX: Readonly<Record<WritingLanguage, { readonly suffix: string; readonly minLength: number } | null>> = {
  fr: { suffix: 'ment', minLength: 7 },
  en: { suffix: 'ly', minLength: 5 },
  other: null,
};
