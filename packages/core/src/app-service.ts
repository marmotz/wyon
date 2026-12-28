import type { AppOps, LanguagePackList, ProfileEntry, UiStringsResult } from './app-ops';
import {
  PROFILES_DIR,
  SETTINGS_FILE,
  applySettingsPatch,
  parseSettings,
  rememberRecent,
  serializeSettings,
  type AppSettings,
  type AppSettingsPatch,
  type RecentProject,
} from './app-settings';
import { addToDictionary, readDictionary } from './dictionary';
import { WyonError } from './errors';
import type { ProjectStore } from './ports';
import { parseProfile, stringifyProfile, type TypographyProfile } from './typography/profile';
import { scanLanguagePacks, type LanguagePackSource, type PackScan } from './typography/packs';

export interface AppDeps {
  /** The application's data folder (settings and global profiles). The shell gives a disk store, tests a memory one. */
  readonly config: ProjectStore;
  /** Where the language packs are read from. */
  readonly languages: LanguagePackSource;
  readonly now?: () => Date;
  /**
   * True when `folder` is an existing directory (symbolic links followed). Defaults to "always": tests and the
   * mock API need no disk.
   */
  readonly folderExists?: (folder: string) => Promise<boolean>;
}

const SAFE_ID = /^[A-Za-z0-9][\w.-]*$/;

/**
 * What belongs to the application and not to a project: global settings, recent projects, language packs
 * and global typography profiles. Calls run one at a time, so two quick updates never lose one another.
 */
export class AppService implements AppOps {
  private tail: Promise<unknown> = Promise.resolve();
  private readonly now: () => Date;

  constructor(private readonly deps: AppDeps) {
    this.now = deps.now ?? (() => new Date());
  }

  private serial<T>(work: () => Promise<T>): Promise<T> {
    const run = this.tail.then(work, work);
    this.tail = run.catch(() => undefined);
    return run;
  }

  private async readSettings(): Promise<AppSettings> {
    const { config } = this.deps;
    return parseSettings((await config.exists(SETTINGS_FILE)) ? await config.read(SETTINGS_FILE) : null);
  }

  private async writeSettings(settings: AppSettings): Promise<void> {
    const content = serializeSettings(settings);
    const { config } = this.deps;
    if (!(await config.exists(SETTINGS_FILE)) || (await config.read(SETTINGS_FILE)) !== content) {
      await config.write(SETTINGS_FILE, content);
    }
  }

  getSettings(): Promise<AppSettings> {
    return this.serial(() => this.readSettings());
  }

  updateSettings(patch: AppSettingsPatch): Promise<AppSettings> {
    return this.serial(async () => {
      const next = applySettingsPatch(await this.readSettings(), patch);
      await this.writeSettings(next);
      return next;
    });
  }

  /** Called by the shell when a project is opened or created: it goes first in the recent list. */
  rememberProject(folder: string, title: string): Promise<void> {
    return this.serial(async () => {
      const settings = await this.readSettings();
      await this.writeSettings(rememberRecent(settings, { folder, title, openedAt: this.now().toISOString() }));
    });
  }

  listRecentProjects(): Promise<RecentProject[]> {
    return this.serial(async () => {
      const settings = await this.readSettings();
      const { folderExists } = this.deps;
      if (!folderExists) return [...settings.recentProjects];
      const kept: RecentProject[] = [];
      for (const project of settings.recentProjects) {
        if (await folderExists(project.folder)) kept.push(project);
      }
      if (kept.length !== settings.recentProjects.length) {
        await this.writeSettings({ ...settings, recentProjects: kept });
      }
      return kept;
    });
  }

  /** Words of the global spelling dictionary. */
  getDictionary(): Promise<string[]> {
    return this.serial(() => readDictionary(this.deps.config));
  }

  /** Adds a word to the global spelling dictionary. */
  addDictionaryWord(word: string): Promise<string[]> {
    return this.serial(() => addToDictionary(this.deps.config, word));
  }

  private scan(): Promise<PackScan> {
    return scanLanguagePacks(this.deps.languages);
  }

  async listLanguagePacks(): Promise<LanguagePackList> {
    const { packs, skipped } = await this.scan();
    return {
      packs: packs.map((p) => ({
        code: p.code,
        name: p.name,
        interface: p.interface,
        work: p.work,
        hasUi: p.ui !== null,
        ...(p.profile ? { profile: p.profile.profile } : {}),
        warnings: p.profile?.warnings ?? [],
      })),
      skipped,
    };
  }

  async getUiStrings(code: string): Promise<UiStringsResult> {
    const pack = (await this.scan()).packs.find((p) => p.code === code);
    if (!pack || pack.ui === null) {
      throw new WyonError('not-found', `no interface strings for language ${String(code)}`);
    }
    return { code: pack.code, strings: pack.ui };
  }

  /**
   * Profile a project of this language starts with: the pack of that exact code, else a pack of the same
   * base language (`en` finds `en-GB`). Null when no pack has a profile.
   */
  async starterProfile(language: string): Promise<TypographyProfile | null> {
    const { packs } = await this.scan();
    const base = (code: string): string => code.split('-')[0].toLowerCase();
    const withProfile = packs.filter((p) => p.profile !== null);
    const hit = withProfile.find((p) => p.code === language) ?? withProfile.find((p) => base(p.code) === base(language));
    return hit?.profile?.profile ?? null;
  }

  async listProfiles(): Promise<ProfileEntry[]> {
    const { packs } = await this.scan();
    const entries: ProfileEntry[] = packs
      .filter((p) => p.profile !== null)
      .map((p) => ({ source: 'starter' as const, packCode: p.code, profile: p.profile!.profile, warnings: p.profile!.warnings }));
    for (const name of await this.deps.config.list(PROFILES_DIR)) {
      if (!name.endsWith('.yaml')) continue;
      const { profile, warnings } = parseProfile(await this.deps.config.read(`${PROFILES_DIR}/${name}`));
      entries.push({ source: 'global', profile: profile.id === '' ? { ...profile, id: name.slice(0, -5) } : profile, warnings });
    }
    return entries;
  }

  saveGlobalProfile(profile: TypographyProfile): Promise<TypographyProfile> {
    return this.serial(async () => {
      if (typeof profile?.id !== 'string' || !SAFE_ID.test(profile.id)) {
        throw new WyonError('invalid', 'a profile id is letters, digits, dots, dashes and underscores');
      }
      const source = stringifyProfile(profile);
      const parsed = parseProfile(source);
      await this.deps.config.write(`${PROFILES_DIR}/${profile.id}.yaml`, source);
      return parsed.profile;
    });
  }

  deleteGlobalProfile(id: string): Promise<void> {
    return this.serial(async () => {
      if (typeof id !== 'string' || !SAFE_ID.test(id)) {
        throw new WyonError('invalid', 'not a valid profile id');
      }
      const path = `${PROFILES_DIR}/${id}.yaml`;
      if (!(await this.deps.config.exists(path))) {
        throw new WyonError('not-found', `no global profile ${id}`);
      }
      await this.deps.config.remove(path);
    });
  }
}
