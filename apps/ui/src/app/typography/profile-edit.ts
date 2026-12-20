import { DEFAULT_LAYOUT, NEUTRAL_TEXT, SPACE_CHARS, type SpaceKind, type TypographyProfile } from '@wyon/core';

export const SPACE_KINDS = Object.keys(SPACE_CHARS) as SpaceKind[];

export type FieldKind = 'text' | 'number' | 'bool' | 'space' | 'nullable-text';

export interface FieldSpec {
  /** Path in the profile, e.g. `['text', 'quotes', 'open']`. */
  readonly path: readonly string[];
  readonly kind: FieldKind;
  /** Interface key of the label. */
  readonly labelKey: string;
}

const f = (path: string, kind: FieldKind, labelKey: string): FieldSpec => ({ path: path.split('.'), kind, labelKey });

/** Rules applied while writing and at export (D86, first part). */
export const TEXT_FIELDS: readonly FieldSpec[] = [
  f('text.quotes.open', 'text', 'typo.quotes-open'),
  f('text.quotes.close', 'text', 'typo.quotes-close'),
  f('text.spaceInsideQuotes', 'space', 'typo.space-inside-quotes'),
  f('text.nestedQuotes.open', 'text', 'typo.nested-open'),
  f('text.nestedQuotes.close', 'text', 'typo.nested-close'),
  f('text.apostrophe', 'text', 'typo.apostrophe'),
  f('text.ellipsis', 'text', 'typo.ellipsis'),
  f('text.asideDash', 'nullable-text', 'typo.aside-dash'),
  f('text.highPunctuation.chars', 'text', 'typo.high-chars'),
  f('text.highPunctuation.space', 'space', 'typo.high-space'),
];

const startingWith = (...keys: string[]): FieldSpec[] => TEXT_FIELDS.filter((field) => keys.includes(field.path[1]!));

/** The text rules as they are shown, by theme. */
export const QUOTE_FIELDS = startingWith('quotes', 'spaceInsideQuotes', 'nestedQuotes');
export const PUNCTUATION_FIELDS = startingWith('apostrophe', 'ellipsis', 'highPunctuation');
export const DASH_FIELDS = startingWith('asideDash');

/** Layout applied at export only (D86, second part). */
export const LAYOUT_FIELDS: readonly FieldSpec[] = [
  f('layout.font', 'text', 'typo.font'),
  f('layout.size', 'number', 'typo.size'),
  f('layout.firstLineIndentTwips', 'number', 'typo.indent'),
  f('layout.lineTwips', 'number', 'typo.line'),
  f('layout.paragraphSpacingTwips', 'number', 'typo.paragraph-spacing'),
  f('layout.justified', 'bool', 'typo.justified'),
  f('layout.hyphenation', 'bool', 'typo.hyphenation'),
];

export function getPath(profile: TypographyProfile, path: readonly string[]): unknown {
  let value: unknown = profile;
  for (const key of path) {
    value = (value as Record<string, unknown> | null)?.[key];
  }
  return value;
}

/** A copy of the profile with one value changed. The profile given is never modified. */
export function setPath(profile: TypographyProfile, path: readonly string[], value: unknown): TypographyProfile {
  const walk = (node: unknown, rest: readonly string[]): unknown => {
    const [key, ...tail] = rest;
    const base = (node ?? {}) as Record<string, unknown>;
    return { ...base, [key as string]: tail.length === 0 ? value : walk(base[key as string], tail) };
  };
  return walk(profile, path) as TypographyProfile;
}

/** The dialogue dash is a character and the space after it; no character means no dialogue dash in this language. */
export function setDialogueDash(profile: TypographyProfile, patch: { char?: string; spaceAfter?: SpaceKind }): TypographyProfile {
  const current = profile.text.dialogueDash;
  const char = patch.char ?? current?.char ?? '';
  const spaceAfter = patch.spaceAfter ?? current?.spaceAfter ?? 'space';
  return setPath(profile, ['text', 'dialogueDash'], char === '' ? null : { char, spaceAfter });
}

/** A usable id from a name: lower case letters, digits and dashes. */
export function slugId(name: string): string {
  return (
    name
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'profile'
  );
}

/** An id not in `taken`: the base, then `base-2`, `base-3`... */
export function freeId(base: string, taken: ReadonlySet<string>): string {
  let id = base;
  for (let n = 2; taken.has(id); n++) {
    id = `${base}-${n}`;
  }
  return id;
}

/** A copy that can be saved as a new global profile: new id and name, same rules (D82: duplicate and modify). */
export function duplicateProfile(profile: TypographyProfile, name: string, taken: ReadonlySet<string>): TypographyProfile {
  return { ...structuredClone(profile), id: freeId(slugId(name), taken), name };
}

/** A blank profile for a language, to start from scratch. */
export function blankProfile(name: string, language: string, taken: ReadonlySet<string>): TypographyProfile {
  return { id: freeId(slugId(name), taken), name, language, text: structuredClone(NEUTRAL_TEXT), layout: { ...DEFAULT_LAYOUT }, extra: {} };
}
