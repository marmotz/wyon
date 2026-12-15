import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { parse } from 'yaml';
import { parseProfile, type ParseResult } from './profile';

export interface LanguagePack {
  readonly code: string;
  readonly name: string;
  readonly interface: boolean;
  readonly work: boolean;
  readonly dir: string;
  readonly profile: ParseResult | null;
  readonly ui: Readonly<Record<string, string>> | null;
}

export interface PackScan {
  readonly packs: readonly LanguagePack[];
  /** Folders that could not be used, with the reason. A broken pack never blocks the others. */
  readonly skipped: readonly { readonly dir: string; readonly reason: string }[];
}

async function readOptional(path: string): Promise<string | null> {
  try {
    return await readFile(path, 'utf8');
  } catch {
    return null;
  }
}

/** A language is a folder under `languages/`: adding one needs no code change. */
export async function scanLanguagePacks(root: string): Promise<PackScan> {
  const packs: LanguagePack[] = [];
  const skipped: { dir: string; reason: string }[] = [];
  let names: string[] = [];
  try {
    names = (await readdir(root, { withFileTypes: true })).filter((e) => e.isDirectory()).map((e) => e.name).sort();
  } catch {
    return { packs, skipped: [{ dir: root, reason: 'folder not found' }] };
  }
  for (const name of names) {
    const dir = join(root, name);
    const manifestText = await readOptional(join(dir, 'language.yaml'));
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
    const profileText = await readOptional(join(dir, 'profile.yaml'));
    const uiText = await readOptional(join(dir, 'ui.json'));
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
      dir,
      profile: profileText === null ? null : parseProfile(profileText),
      ui,
    });
  }
  return { packs, skipped };
}
