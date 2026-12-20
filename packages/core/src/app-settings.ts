import { parse } from 'yaml';
import { dumpYaml } from './front-matter';
import { WyonError } from './errors';
import { DEFAULT_KEEP } from './versions';

/** File of the global settings, in the application's data folder (settings.md, first level). */
export const SETTINGS_FILE = 'settings.yaml';
/** Global typography profiles, one file each, in the application's data folder (T32). */
export const PROFILES_DIR = 'profiles';
export const MAX_RECENT_PROJECTS = 10;

/** How long a message stays on screen by default. */
export const DEFAULT_NOTICE_SECONDS = 30;

export type StartupMode = 'home' | 'last-project';

/** What opening a project does when another one is already open in the window: ask, or always the same answer. */
export type OpenTargetSetting = 'ask' | 'new-window' | 'same-window';

const OPEN_TARGET_SETTINGS: readonly OpenTargetSetting[] = ['ask', 'new-window', 'same-window'];

export interface RecentProject {
  readonly folder: string;
  readonly title: string;
  /** ISO date of the last opening. */
  readonly openedAt: string;
}

export interface AppSettings {
  /** Interface language: code of a language pack. */
  readonly language: string;
  /** Versions kept for each text, 0 for all of them (D30). */
  readonly versionsKept: number;
  /** Seconds before a message of the application goes away on its own, 0 to keep it until closed. */
  readonly noticeSeconds: number;
  /** Command id to key combination. Empty: the defaults. */
  readonly shortcuts: Readonly<Record<string, string>>;
  readonly startup: StartupMode;
  readonly openTarget: OpenTargetSetting;
  /** Newest version whose changelog was announced; absent until the first launch that knows one. */
  readonly changelogSeen?: string;
  /** Opens the changelog page after an update. */
  readonly showChangelog: boolean;
  /** Newest first. Maintained by the application, not by {@link AppSettingsPatch}. */
  readonly recentProjects: readonly RecentProject[];
  /** Unknown keys, kept (T12). */
  readonly extra: Readonly<Record<string, unknown>>;
}

export const DEFAULT_SETTINGS: AppSettings = {
  language: 'fr',
  versionsKept: DEFAULT_KEEP,
  noticeSeconds: DEFAULT_NOTICE_SECONDS,
  shortcuts: {},
  startup: 'home',
  openTarget: 'ask',
  showChangelog: true,
  recentProjects: [],
  extra: {},
};

export interface AppSettingsPatch {
  readonly language?: string;
  readonly versionsKept?: number;
  readonly noticeSeconds?: number;
  /** Replaces all the shortcuts. */
  readonly shortcuts?: Readonly<Record<string, string>>;
  readonly startup?: StartupMode;
  readonly openTarget?: OpenTargetSetting;
  readonly changelogSeen?: string;
  readonly showChangelog?: boolean;
}

const isMap = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Reads the settings file. A missing or damaged value falls back to its default; nothing throws (D23). */
export function parseSettings(source: string | null): AppSettings {
  if (source === null) return DEFAULT_SETTINGS;
  let data: unknown;
  try {
    data = parse(source);
  } catch {
    return DEFAULT_SETTINGS;
  }
  if (!isMap(data)) return DEFAULT_SETTINGS;
  const { language, versionsKept, noticeSeconds, shortcuts, startup, openTarget, changelogSeen, showChangelog, recentProjects, ...extra } = data;
  return {
    language: typeof language === 'string' && language !== '' ? language : DEFAULT_SETTINGS.language,
    versionsKept: typeof versionsKept === 'number' && Number.isInteger(versionsKept) && versionsKept >= 0 ? versionsKept : DEFAULT_KEEP,
    noticeSeconds: typeof noticeSeconds === 'number' && Number.isInteger(noticeSeconds) && noticeSeconds >= 0 ? noticeSeconds : DEFAULT_NOTICE_SECONDS,
    shortcuts: isMap(shortcuts) ? Object.fromEntries(Object.entries(shortcuts).filter(([, v]) => typeof v === 'string')) as Record<string, string> : {},
    startup: startup === 'last-project' ? 'last-project' : 'home',
    openTarget: OPEN_TARGET_SETTINGS.find((t) => t === openTarget) ?? 'ask',
    ...(typeof changelogSeen === 'string' && changelogSeen !== '' ? { changelogSeen } : {}),
    showChangelog: showChangelog !== false,
    recentProjects: (Array.isArray(recentProjects) ? recentProjects : []).flatMap((r): RecentProject[] =>
      isMap(r) && typeof r['folder'] === 'string' && r['folder'] !== ''
        ? [{ folder: r['folder'], title: typeof r['title'] === 'string' ? r['title'] : '', openedAt: typeof r['openedAt'] === 'string' ? r['openedAt'] : '' }]
        : [],
    ),
    extra,
  };
}

export function serializeSettings(settings: AppSettings): string {
  return dumpYaml({
    language: settings.language,
    versionsKept: settings.versionsKept,
    noticeSeconds: settings.noticeSeconds,
    shortcuts: Object.keys(settings.shortcuts).length === 0 ? undefined : Object.fromEntries(Object.entries(settings.shortcuts).sort(([a], [b]) => (a < b ? -1 : 1))),
    startup: settings.startup,
    openTarget: settings.openTarget,
    changelogSeen: settings.changelogSeen,
    showChangelog: settings.showChangelog,
    recentProjects: settings.recentProjects.length === 0 ? undefined : settings.recentProjects,
    ...settings.extra,
  });
}

/** Strict writing: a bad value is refused with a reason. */
export function applySettingsPatch(settings: AppSettings, patch: AppSettingsPatch): AppSettings {
  let next = settings;
  if (patch.language !== undefined) {
    if (typeof patch.language !== 'string' || patch.language.trim() === '') throw new WyonError('invalid', 'language cannot be empty');
    next = { ...next, language: patch.language.trim() };
  }
  if (patch.versionsKept !== undefined) {
    if (!Number.isInteger(patch.versionsKept) || patch.versionsKept < 0 || patch.versionsKept > 10_000) {
      throw new WyonError('invalid', 'versionsKept must be a whole number from 0 (keep all) to 10000');
    }
    next = { ...next, versionsKept: patch.versionsKept };
  }
  if (patch.noticeSeconds !== undefined) {
    if (!Number.isInteger(patch.noticeSeconds) || patch.noticeSeconds < 0 || patch.noticeSeconds > 3600) {
      throw new WyonError('invalid', 'noticeSeconds must be a whole number from 0 (never) to 3600');
    }
    next = { ...next, noticeSeconds: patch.noticeSeconds };
  }
  if (patch.shortcuts !== undefined) {
    if (!isMap(patch.shortcuts) || !Object.values(patch.shortcuts).every((v) => typeof v === 'string')) {
      throw new WyonError('invalid', 'shortcuts must map command ids to key combinations');
    }
    next = { ...next, shortcuts: { ...patch.shortcuts } };
  }
  if (patch.startup !== undefined) {
    if (patch.startup !== 'home' && patch.startup !== 'last-project') throw new WyonError('invalid', 'startup must be home or last-project');
    next = { ...next, startup: patch.startup };
  }
  if (patch.openTarget !== undefined) {
    if (!OPEN_TARGET_SETTINGS.includes(patch.openTarget)) throw new WyonError('invalid', 'openTarget must be ask, new-window or same-window');
    next = { ...next, openTarget: patch.openTarget };
  }
  if (patch.changelogSeen !== undefined) {
    if (typeof patch.changelogSeen !== 'string' || patch.changelogSeen.trim() === '') throw new WyonError('invalid', 'changelogSeen must be a version');
    next = { ...next, changelogSeen: patch.changelogSeen.trim() };
  }
  if (patch.showChangelog !== undefined) {
    if (typeof patch.showChangelog !== 'boolean') throw new WyonError('invalid', 'showChangelog must be true or false');
    next = { ...next, showChangelog: patch.showChangelog };
  }
  return next;
}

/** Puts a project first in the recent list, once. */
export function rememberRecent(settings: AppSettings, project: RecentProject): AppSettings {
  const rest = settings.recentProjects.filter((r) => r.folder !== project.folder);
  return { ...settings, recentProjects: [project, ...rest].slice(0, MAX_RECENT_PROJECTS) };
}

/** A status as the app settings used to store it, before they moved into the project (D84). */
export interface LegacyStatus {
  readonly id: string;
  readonly name?: string;
}

/**
 * The `statuses` key an older version left in the settings file (it lands in `extra`).
 * Read only by the format 1 to 2 migration, to reuse the names the author gave.
 */
export function legacyStatuses(settings: AppSettings): readonly LegacyStatus[] {
  const raw = settings.extra['statuses'];
  const seen = new Set<string>();
  const list: LegacyStatus[] = [];
  for (const s of Array.isArray(raw) ? raw : []) {
    const id = isMap(s) ? s['id'] : typeof s === 'string' ? s : undefined;
    if (typeof id !== 'string' || id === '' || seen.has(id)) continue;
    seen.add(id);
    const name = isMap(s) && typeof s['name'] === 'string' && s['name'] !== '' ? s['name'] : undefined;
    list.push({ id, ...(name === undefined ? {} : { name }) });
  }
  return list;
}
