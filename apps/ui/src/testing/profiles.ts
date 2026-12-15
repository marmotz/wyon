import { parseProfile, type TypographyProfile } from '@wyon/core';

/** The French starter profile (docs/technical/typography-and-languages.md), for tests. */
export const FRENCH_PROFILE: TypographyProfile = parseProfile(
  [
    'id: fr-novel',
    'name: Francais, roman',
    'language: fr',
    'text:',
    '  quotes: { open: "«", close: "»" }',
    '  nestedQuotes: { open: "“", close: "”" }',
    '  spaceInsideQuotes: nbsp',
    '  apostrophe: "’"',
    '  ellipsis: "…"',
    '  dialogueDash: { char: "—", spaceAfter: nbsp }',
    '  asideDash: "–"',
    '  highPunctuation: { chars: "?!:;", space: nbsp }',
  ].join('\n'),
).profile;
