import { parse, stringify } from 'yaml';
import { DEFAULT_LAYOUT, NEUTRAL_TEXT, parseProfile, stringifyProfile, type ParseResult, type TypographyProfile } from './profile';

/** Plain mapping of a profile, the form kept in `wyon.yaml` (T32). */
export function profileToRecord(profile: TypographyProfile): Record<string, unknown> {
  return parse(stringifyProfile(profile)) as Record<string, unknown>;
}

/** Tolerant reading of the mapping found in `wyon.yaml`. */
export function profileFromRecord(record: Readonly<Record<string, unknown>>): ParseResult {
  return parseProfile(stringify(record, { lineWidth: 0 }));
}

/** Profile of a project that has none and whose language has no starter pack: change nothing, export plainly. */
export function neutralProfile(language: string): TypographyProfile {
  return { id: 'neutral', name: 'Neutral', language, text: NEUTRAL_TEXT, layout: DEFAULT_LAYOUT, extra: {} };
}
