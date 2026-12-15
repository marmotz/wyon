import { parse } from 'yaml';
import { parseProfile, type ParseResult } from './profile';

/**
 * Where language packs come from. The shell implements it on top of the `languages/` folder
 * (and the user's own folder), tests implement it in memory.
 */
export interface LanguagePackSource {
  /** Names of the pack folders, or null when the languages folder itself does not exist. */
  folders(): Promise<string[] | null>;
  /** Content of `<folder>/<file>`, or null when that file does not exist. */
  readFile(folder: string, file: string): Promise<string | null>;
}

export interface LanguagePack {
  readonly code: string;
  readonly name: string;
  /** Can be used as interface language. */
  readonly interface: boolean;
  /** Can be used as the language of a work. */
  readonly work: boolean;
  /** Folder name inside the languages folder. */
  readonly dir: string;
  readonly profile: ParseResult | null;
  readonly ui: Readonly<Record<string, string>> | null;
}

export interface PackScan {
  readonly packs: readonly LanguagePack[];
  /** Folders that could not be used, with the reason. A broken pack never blocks the others. */
  readonly skipped: readonly { readonly dir: string; readonly reason: string }[];
}

/** A language is a folder: adding one needs no code change (T31). */
export async function scanLanguagePacks(source: LanguagePackSource): Promise<PackScan> {
  const packs: LanguagePack[] = [];
  const skipped: { dir: string; reason: string }[] = [];
  const folders = await source.folders();
  if (folders === null) {
    return { packs, skipped: [{ dir: '.', reason: 'folder not found' }] };
  }
  for (const name of [...folders].sort()) {
    const manifestText = await source.readFile(name, 'language.yaml');
    if (manifestText === null) {
      skipped.push({ dir: name, reason: 'language.yaml is missing' });
      continue;
    }
    let manifest: Record<string, unknown>;
    try {
      manifest = (parse(manifestText) ?? {}) as Record<string, unknown>;
    } catch {
      skipped.push({ dir: name, reason: 'language.yaml is not valid YAML' });
      continue;
    }
    if (typeof manifest['code'] !== 'string' || !manifest['code']) {
      skipped.push({ dir: name, reason: 'language.yaml has no code' });
      continue;
    }
    const profileText = await source.readFile(name, 'profile.yaml');
    const uiText = await source.readFile(name, 'ui.json');
    let ui: Record<string, string> | null = null;
    if (uiText !== null) {
      try {
        ui = JSON.parse(uiText) as Record<string, string>;
      } catch {
        skipped.push({ dir: name, reason: 'ui.json is not valid JSON (pack kept without interface)' });
      }
    }
    packs.push({
      code: manifest['code'],
      name: typeof manifest['name'] === 'string' ? manifest['name'] : manifest['code'],
      interface: manifest['interface'] === true,
      work: manifest['work'] === true,
      dir: name,
      profile: profileText === null ? null : parseProfile(profileText),
      ui,
    });
  }
  return { packs, skipped };
}
