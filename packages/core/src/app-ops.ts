import type { AppSettings, AppSettingsPatch, RecentProject } from './app-settings';
import type { TypographyProfile } from './typography/profile';

/** A language pack as the interface needs it (T31). */
export interface LanguagePackInfo {
  readonly code: string;
  readonly name: string;
  /** Can be the interface language. */
  readonly interface: boolean;
  /** Can be the language of a work. */
  readonly work: boolean;
  readonly hasUi: boolean;
  /** Starting profile of the pack, when it has a usable one. */
  readonly profile?: TypographyProfile;
  readonly warnings: readonly string[];
}

export interface LanguagePackList {
  readonly packs: readonly LanguagePackInfo[];
  /** Folders ignored, with the reason: a broken pack never blocks the others. */
  readonly skipped: readonly { readonly dir: string; readonly reason: string }[];
}

export interface UiStringsResult {
  readonly code: string;
  readonly strings: Readonly<Record<string, string>>;
}

export interface ProfileEntry {
  /** `starter` comes with a language pack, `global` was saved by the author (T32). */
  readonly source: 'starter' | 'global';
  /** Pack it comes from, for a starter profile. */
  readonly packCode?: string;
  readonly profile: TypographyProfile;
  readonly warnings: readonly string[];
}

/** Operations that belong to the application, not to an open project. Plain data in and out. */
export interface AppOps {
  getSettings(): Promise<AppSettings>;
  /** Changes some global settings. A bad value is refused. */
  updateSettings(patch: AppSettingsPatch): Promise<AppSettings>;
  /** Newest first. */
  listRecentProjects(): Promise<RecentProject[]>;
  /** Language packs found in the application (and the folders that could not be used). */
  listLanguagePacks(): Promise<LanguagePackList>;
  /** Interface strings of a language pack, for the interface to load. */
  getUiStrings(code: string): Promise<UiStringsResult>;
  /** Starter profiles (one per language pack) and the author's global profiles. */
  listProfiles(): Promise<ProfileEntry[]>;
  /** Creates or replaces a global profile (id is the key). */
  saveGlobalProfile(profile: TypographyProfile): Promise<TypographyProfile>;
  deleteGlobalProfile(id: string): Promise<void>;
}

const NAMES: Record<keyof AppOps, true> = {
  getSettings: true,
  updateSettings: true,
  listRecentProjects: true,
  listLanguagePacks: true,
  getUiStrings: true,
  listProfiles: true,
  saveGlobalProfile: true,
  deleteGlobalProfile: true,
};

/** Every application operation name, like {@link PROJECT_OPERATION_NAMES}. */
export const APP_OPERATION_NAMES = Object.keys(NAMES) as (keyof AppOps)[];
