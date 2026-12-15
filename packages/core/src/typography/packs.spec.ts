import { cp, mkdir, mkdtemp, readFile, readdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LANGUAGES } from '../../test/language-helpers';
import { scanLanguagePacks, type LanguagePackSource } from './packs';
import { applyTextRules } from './rules';

/** Disk-backed source, as the shell will provide it. */
function diskSource(root: string): LanguagePackSource {
  return {
    async folders() {
      try {
        return (await readdir(root, { withFileTypes: true })).filter((e) => e.isDirectory()).map((e) => e.name);
      } catch {
        return null;
      }
    },
    async readFile(folder, file) {
      try {
        return await readFile(join(root, folder, file), 'utf8');
      } catch {
        return null;
      }
    },
  };
}

async function copyOfStarters(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), 'wyon-languages-'));
  await cp(LANGUAGES, root, { recursive: true });
  return root;
}

describe('language packs', () => {
  it('finds the three starter languages with their profile and interface texts', async () => {
    const { packs, skipped } = await scanLanguagePacks(diskSource(LANGUAGES));
    expect(skipped).toEqual([]);
    expect(packs.map((p) => p.code)).toEqual(['en-GB', 'en-US', 'fr']);
    expect(packs.every((p) => p.profile?.warnings.length === 0 && p.ui?.['app.title'] === 'WYON')).toBe(true);
    expect(packs.every((p) => p.interface && p.work)).toBe(true);
  });

  it('works with an in-memory source', async () => {
    const files: Record<string, Record<string, string>> = { xx: { 'language.yaml': 'code: xx\nname: Test\n' } };
    const { packs } = await scanLanguagePacks({
      folders: async () => Object.keys(files),
      readFile: async (folder, file) => files[folder]?.[file] ?? null,
    });
    expect(packs).toMatchObject([{ code: 'xx', name: 'Test', interface: false, work: false, profile: null, ui: null }]);
  });

  it('a new language is just a new folder: no code change', async () => {
    const root = await copyOfStarters();
    await mkdir(join(root, 'de'));
    await writeFile(join(root, 'de', 'language.yaml'), 'code: de\nname: Deutsch\nwork: true\n');
    await writeFile(
      join(root, 'de', 'profile.yaml'),
      'id: de-novel\nname: Deutsch, Roman\nlanguage: de\ntext:\n  quotes: { open: "„", close: "“" }\n  apostrophe: "’"\n',
    );
    const { packs } = await scanLanguagePacks(diskSource(root));
    const de = packs.find((p) => p.code === 'de')!;
    expect(packs).toHaveLength(4);
    expect(applyTextRules('Er sagte "Hallo"', de.profile!.profile)).toBe('Er sagte „Hallo“');
  });

  it('a broken pack is skipped with a reason and never blocks the others', async () => {
    const root = await copyOfStarters();
    await mkdir(join(root, 'nomanifest'));
    await mkdir(join(root, 'badyaml'));
    await writeFile(join(root, 'badyaml', 'language.yaml'), 'code: [x');
    await mkdir(join(root, 'nocode'));
    await writeFile(join(root, 'nocode', 'language.yaml'), 'name: Missing code\n');
    await writeFile(join(root, 'fr', 'ui.json'), '{ broken');
    const { packs, skipped } = await scanLanguagePacks(diskSource(root));
    expect(packs.map((p) => p.code)).toEqual(['en-GB', 'en-US', 'fr']);
    expect(skipped.map((s) => s.reason).sort()).toEqual([
      'language.yaml has no code',
      'language.yaml is missing',
      'language.yaml is not valid YAML',
      'ui.json is not valid JSON (pack kept without interface)',
    ]);
    expect(packs.find((p) => p.code === 'fr')!.ui).toBeNull();
  });

  it('reports a missing folder instead of throwing', async () => {
    expect((await scanLanguagePacks(diskSource('/nonexistent-wyon-folder'))).skipped[0].reason).toBe('folder not found');
  });
});
