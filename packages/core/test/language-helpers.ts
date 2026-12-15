import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseProfile, type TypographyProfile } from '../src/typography/profile';

/** Starter language packs live at the repository root, in `languages/`. */
export const LANGUAGES = join(import.meta.dirname, '..', '..', '..', 'languages');

export function starter(code: string): TypographyProfile {
  const { profile, warnings } = parseProfile(readFileSync(join(LANGUAGES, code, 'profile.yaml'), 'utf8'));
  if (warnings.length) throw new Error(`starter ${code}: ${warnings.join('; ')}`);
  return profile;
}

export const NB = ' ';
