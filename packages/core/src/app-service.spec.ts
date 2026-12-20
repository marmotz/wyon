import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LANGUAGES, starter } from '../test/language-helpers';
import { APP_OPERATION_NAMES } from './app-ops';
import { AppService } from './app-service';
import { DEFAULT_SETTINGS, legacyStatuses, MAX_RECENT_PROJECTS, parseSettings, serializeSettings, applySettingsPatch } from './app-settings';
import { createMemoryStore } from './memory-store';
import type { LanguagePackSource } from './typography/packs';

/** The real starter packs of the repository, read from the disk (test only). */
const diskLanguages: LanguagePackSource = {
  async folders() {
    return readdirSync(LANGUAGES, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
  },
  async readFile(folder, file) {
    try {
      return readFileSync(join(LANGUAGES, folder, file), 'utf8');
    } catch {
      return null;
    }
  },
};

function memoryLanguages(packs: Record<string, Record<string, string>>): LanguagePackSource {
  return { folders: async () => Object.keys(packs), readFile: async (folder, file) => packs[folder]?.[file] ?? null };
}

function service(languages: LanguagePackSource = diskLanguages, now = () => new Date('2026-12-15T10:00:00Z')) {
  const config = createMemoryStore();
  return { config, app: new AppService({ config, languages, now }) };
}

describe('global settings (settings.md)', () => {
  it('starts from sensible defaults without writing anything', async () => {
    const { app, config } = service();
    expect(await app.getSettings()).toEqual(DEFAULT_SETTINGS);
    expect(DEFAULT_SETTINGS).toMatchObject({ versionsKept: 10, noticeSeconds: 30, startup: 'home', openTarget: 'ask' });
    expect(DEFAULT_SETTINGS).not.toHaveProperty('statuses');
    expect(config.files.size).toBe(0);
  });

  it('writes a readable file and reads it back', async () => {
    const { app, config } = service();
    const next = await app.updateSettings({
      language: 'en-GB',
      versionsKept: 0,
      shortcuts: { 'text.save': 'Ctrl+S' },
      startup: 'last-project',
      openTarget: 'new-window',
    });
    expect(next).toMatchObject({ language: 'en-GB', versionsKept: 0, startup: 'last-project' });
    expect(config.files.get('settings.yaml')).toBe(
      'language: en-GB\nversionsKept: 0\nnoticeSeconds: 30\nshortcuts:\n  text.save: Ctrl+S\nstartup: last-project\nopenTarget: new-window\nshowChangelog: true\n',
    );
    expect(await service().app.getSettings()).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings(config.files.get('settings.yaml')!)).toEqual(next);
  });

  it('refuses bad values and changes nothing', async () => {
    const { app, config } = service();
    for (const patch of [
      { language: ' ' },
      { versionsKept: -1 },
      { versionsKept: 1.5 },
      { noticeSeconds: -1 },
      { noticeSeconds: 1.5 },
      { noticeSeconds: 3601 },
      { shortcuts: { a: 1 } as never },
      { startup: 'never' as never },
      { openTarget: 'sometimes' as never },
    ]) {
      await expect(app.updateSettings(patch)).rejects.toMatchObject({ code: 'invalid' });
    }
    expect(config.files.size).toBe(0);
  });

  it('reads a damaged or foreign file without failing, and keeps unknown keys', () => {
    expect(parseSettings(': : not yaml [')).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('- a list')).toEqual(DEFAULT_SETTINGS);
    const odd = parseSettings('language: 12\nversionsKept: many\nnoticeSeconds: -4\nstatuses:\n  - id: a\n  - 5\n  - id: a\n  - todo\nstartup: sometimes\nopenTarget: elsewhere\ntheme: dark\n');
    expect(odd).toMatchObject({ language: 'fr', versionsKept: 10, noticeSeconds: 30, startup: 'home', openTarget: 'ask', extra: { theme: 'dark' } });
    expect(odd).not.toHaveProperty('statuses');
    expect(odd.extra).toHaveProperty('statuses'); // an old key is kept, not interpreted
    expect(legacyStatuses(odd)).toEqual([{ id: 'a' }, { id: 'todo' }]);
    expect(serializeSettings(odd)).toContain('theme: dark');
    expect(serializeSettings(odd)).toContain('statuses:');
  });

  it('ignores a statuses patch and keeps no app statuses', async () => {
    const { app, config } = service();
    const next = await app.updateSettings({ language: 'en-GB', statuses: [{ id: 'x' }] } as never);
    expect(next).not.toHaveProperty('statuses');
    expect(config.files.get('settings.yaml')).not.toContain('statuses');
    expect(legacyStatuses(DEFAULT_SETTINGS)).toEqual([]);
  });

  it('keeps the changelog settings, and refuses bad values', async () => {
    expect(DEFAULT_SETTINGS.showChangelog).toBe(true);
    expect(DEFAULT_SETTINGS.changelogSeen).toBeUndefined();
    const written = serializeSettings(applySettingsPatch(DEFAULT_SETTINGS, { changelogSeen: '0.2.0', showChangelog: false }));
    expect(parseSettings(written)).toMatchObject({ changelogSeen: '0.2.0', showChangelog: false, extra: {} });
    expect(parseSettings('changelogSeen: 3\nshowChangelog: nope\n')).toMatchObject({ showChangelog: true });
    expect(parseSettings('changelogSeen: 3\n').changelogSeen).toBeUndefined();
    expect(() => applySettingsPatch(DEFAULT_SETTINGS, { changelogSeen: ' ' })).toThrow();
    expect(() => applySettingsPatch(DEFAULT_SETTINGS, { showChangelog: 'yes' as never })).toThrow();
  });

  it('round-trips each openTarget value and reads it from the file', async () => {
    for (const openTarget of ['ask', 'new-window', 'same-window'] as const) {
      const { app, config } = service();
      expect((await app.updateSettings({ openTarget })).openTarget).toBe(openTarget);
      expect(parseSettings(config.files.get('settings.yaml')!).openTarget).toBe(openTarget);
    }
  });

  it('keeps the recent projects, newest first, once each, at most ten', async () => {
    let day = 1;
    const { app } = service(diskLanguages, () => new Date(Date.UTC(2026, 11, day++)));
    await app.rememberProject('/a', 'A');
    await app.rememberProject('/b', 'B');
    await app.rememberProject('/a', 'A again');
    expect((await app.listRecentProjects()).map((r) => [r.folder, r.title])).toEqual([['/a', 'A again'], ['/b', 'B']]);
    for (let i = 0; i < 15; i++) await app.rememberProject(`/p${i}`, `P${i}`);
    expect(await app.listRecentProjects()).toHaveLength(MAX_RECENT_PROJECTS);
    expect((await app.getSettings()).recentProjects[0].folder).toBe('/p14');
    await app.updateSettings({ language: 'fr' });
    expect(await app.listRecentProjects()).toHaveLength(MAX_RECENT_PROJECTS);
  });

  it('prunes and persists the recent projects whose folder no longer exists', async () => {
    const config = createMemoryStore();
    const existing = new Set(['/a', '/b', '/c']);
    const checked: string[] = [];
    const folderExists = async (folder: string) => {
      checked.push(folder);
      return existing.has(folder);
    };
    let day = 1;
    const app = new AppService({ config, languages: diskLanguages, now: () => new Date(Date.UTC(2026, 11, day++)), folderExists });
    for (const f of ['/a', '/b', '/c']) await app.rememberProject(f, f);
    existing.delete('/b');
    expect((await app.listRecentProjects()).map((r) => r.folder)).toEqual(['/c', '/a']);
    expect((await app.getSettings()).recentProjects.map((r) => r.folder)).toEqual(['/c', '/a']);
    existing.add('/b');
    expect((await app.listRecentProjects()).map((r) => r.folder)).toEqual(['/c', '/a']);
    expect(checked).toContain('/b');
  });

  it('does not rewrite the settings when every recent folder exists', async () => {
    const config = createMemoryStore();
    const app = new AppService({ config, languages: diskLanguages, folderExists: async () => true });
    await app.rememberProject('/a', 'A');
    const writes: string[] = [];
    const write = config.write.bind(config);
    config.write = async (path: string, content: string) => {
      writes.push(path);
      return write(path, content);
    };
    expect(await app.listRecentProjects()).toHaveLength(1);
    expect(writes).toEqual([]);
  });

  it('keeps every recent project when no folderExists port is given', async () => {
    const { app } = service();
    await app.rememberProject('/nowhere', 'N');
    expect((await app.listRecentProjects()).map((r) => r.folder)).toEqual(['/nowhere']);
  });

  it('two quick updates do not lose one another', async () => {
    const { app } = service();
    await Promise.all([app.updateSettings({ language: 'en-US' }), app.updateSettings({ versionsKept: 3 })]);
    expect(await app.getSettings()).toMatchObject({ language: 'en-US', versionsKept: 3 });
  });
});

describe('language packs and interface strings', () => {
  it('lists the starter packs with their profile', async () => {
    const { app } = service();
    const { packs, skipped } = await app.listLanguagePacks();
    expect(skipped).toEqual([]);
    expect(packs.map((p) => p.code)).toEqual(['en-GB', 'en-US', 'fr']);
    expect(packs.find((p) => p.code === 'fr')).toMatchObject({ name: 'Français', interface: true, work: true, hasUi: true, warnings: [] });
    expect(packs.find((p) => p.code === 'fr')!.profile).toEqual(starter('fr'));
  });

  it('delivers the strings of a language, refuses an unknown one', async () => {
    const { app } = service();
    const fr = await app.getUiStrings('fr');
    expect(fr.code).toBe('fr');
    expect(fr.strings['menu.file']).toBe('Fichier');
    await expect(app.getUiStrings('xx')).rejects.toMatchObject({ code: 'not-found' });
  });

  it('a pack added as a folder is found, a broken one is reported and ignored', async () => {
    const { app } = service(
      memoryLanguages({
        de: { 'language.yaml': 'code: de\nname: Deutsch\ninterface: true\nwork: true\n', 'ui.json': '{"menu.file":"Datei"}' },
        broken: { 'language.yaml': 'name: no code\n' },
      }),
    );
    const { packs, skipped } = await app.listLanguagePacks();
    expect(packs.map((p) => p.code)).toEqual(['de']);
    expect(skipped).toEqual([{ dir: 'broken', reason: 'language.yaml has no code' }]);
    expect((await app.getUiStrings('de')).strings).toEqual({ 'menu.file': 'Datei' });
    expect(await app.starterProfile('de')).toBeNull();
  });

  it('finds the starter profile of a language, or of its base language', async () => {
    const { app } = service();
    expect((await app.starterProfile('fr'))!.id).toBe(starter('fr').id);
    expect((await app.starterProfile('en-GB'))!.id).toBe(starter('en-GB').id);
    expect((await app.starterProfile('en-AU'))!.language).toMatch(/^en/);
    expect(await app.starterProfile('ja')).toBeNull();
  });
});

describe('global typography profiles (T32)', () => {
  it('lists starter profiles then the author profiles, saves and deletes', async () => {
    const { app, config } = service();
    expect((await app.listProfiles()).map((e) => e.source)).toEqual(['starter', 'starter', 'starter']);
    const mine = { ...starter('fr'), id: 'fr-poem', name: 'Français, poème' };
    expect(await app.saveGlobalProfile(mine)).toEqual(mine);
    expect(config.files.get('profiles/fr-poem.yaml')).toContain('name: Français, poème');
    const list = await app.listProfiles();
    expect(list.at(-1)).toMatchObject({ source: 'global', profile: { id: 'fr-poem' }, warnings: [] });
    await app.deleteGlobalProfile('fr-poem');
    expect(await app.listProfiles()).toHaveLength(3);
    await expect(app.deleteGlobalProfile('fr-poem')).rejects.toMatchObject({ code: 'not-found' });
  });

  it('refuses an id that could name another file', async () => {
    const { app } = service();
    await expect(app.saveGlobalProfile({ ...starter('fr'), id: '../settings' })).rejects.toMatchObject({ code: 'invalid' });
    await expect(app.deleteGlobalProfile('../settings')).rejects.toMatchObject({ code: 'invalid' });
  });
});

it('names every application operation once', () => {
  expect(APP_OPERATION_NAMES.sort()).toEqual(
    ['deleteGlobalProfile', 'getSettings', 'getUiStrings', 'listLanguagePacks', 'listProfiles', 'listRecentProjects', 'saveGlobalProfile', 'updateSettings'].sort(),
  );
});
