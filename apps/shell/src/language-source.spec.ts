import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AppService, createMemoryStore, scanLanguagePacks } from '@wyon/core';
import { createLanguagePackSource } from './language-source';

const REPOSITORY_LANGUAGES = join(import.meta.dirname, '..', '..', '..', 'languages');

describe('language packs from a folder', () => {
  it('reads the starter packs of the repository', async () => {
    const { packs, skipped } = await scanLanguagePacks(createLanguagePackSource(REPOSITORY_LANGUAGES));
    expect(skipped).toEqual([]);
    expect(packs.map((p) => p.code)).toEqual(['en-GB', 'en-US', 'fr']);
    expect(packs.every((p) => p.ui !== null && p.profile !== null && p.profile.warnings.length === 0)).toBe(true);
  });

  it('adding a language is adding a folder, a broken folder is skipped with its reason', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'wyon-languages-'));
    await mkdir(join(dir, 'de'));
    await writeFile(join(dir, 'de', 'language.yaml'), 'code: de\nname: Deutsch\ninterface: true\nwork: true\n');
    await writeFile(join(dir, 'de', 'ui.json'), '{"menu.file":"Datei"}');
    await mkdir(join(dir, 'broken'));
    await writeFile(join(dir, 'broken', 'language.yaml'), 'code: [unclosed\nname: {');
    await writeFile(join(dir, 'stray-file.txt'), 'ignored: not a folder');
    const { packs, skipped } = await scanLanguagePacks(createLanguagePackSource(dir));
    expect(packs.map((p) => [p.code, p.name, p.ui])).toEqual([['de', 'Deutsch', { 'menu.file': 'Datei' }]]);
    expect(skipped).toEqual([{ dir: 'broken', reason: 'language.yaml is not valid YAML' }]);
  });

  it('a missing languages folder is reported, not thrown', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'wyon-languages-'));
    const result = await scanLanguagePacks(createLanguagePackSource(join(dir, 'absent')));
    expect(result).toEqual({ packs: [], skipped: [{ dir: '.', reason: 'folder not found' }] });
  });

  it('refuses names that climb out of the folder', async () => {
    const source = createLanguagePackSource(REPOSITORY_LANGUAGES);
    expect(await source.readFile('..', 'index.ts')).toBeNull();
    expect(await source.readFile('fr', '../index.ts')).toBeNull();
    expect(await source.readFile('fr', 'missing.json')).toBeNull();
  });

  it('feeds the application service: strings and starter profiles', async () => {
    const app = new AppService({ config: createMemoryStore(), languages: createLanguagePackSource(REPOSITORY_LANGUAGES) });
    expect((await app.getUiStrings('en-GB')).strings['menu.file']).toBe('File');
    expect((await app.starterProfile('fr'))!.name).toBe('Français, roman');
  });
});
