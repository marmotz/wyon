import { parse } from 'yaml';
import { dumpYaml } from './front-matter';
import { WyonError } from './errors';
import { DEFAULT_KEEP } from './versions';

/** File of the global settings, in the application's data folder (settings.md, first level). */
export const SETTINGS_FILE = 'settings.yaml';
/** Global typography profiles, one file each, in the application's data folder (T32). */
export const PROFILES_DIR = 'profiles';
export const MAX_RECENT_PROJECTS = 10;

/** A progress status (D84). A starter status has no name: the interface translates its id. */
export interface StatusDef {
  readonly id: string;
  readonly name?: string;
}

export const DEFAULT_STATUSES: readonly StatusDef[] = [{ id: 'todo' }, { id: 'done' }];

export type StartupMode = 'home' | 'last-project';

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
  readonly statuses: readonly StatusDef[];
  /** Command id to key combination. Empty: the defaults. */
  readonly shortcuts: Readonly<Record<string, string>>;
  readonly startup: StartupMode;
  /** Newest first. Maintained by the application, not by {@link AppSettingsPatch}. */
  readonly recentProjects: readonly RecentProject[];
  /** Unknown keys, kept (T12). */
  readonly extra: Readonly<Record<string, unknown>>;
}

export const DEFAULT_SETTINGS: AppSettings = {
  language: 'fr',
  versionsKept: DEFAULT_KEEP,
  statuses: DEFAULT_STATUSES,
  shortcuts: {},
  startup: 'home',
  recentProjects: [],
  extra: {},
};

export interface AppSettingsPatch {
  readonly language?: string;
  readonly versionsKept?: number;
  readonly statuses?: readonly StatusDef[];
  /** Replaces all the shortcuts. */
  readonly shortcuts?: Readonly<Record<string, string>>;
  readonly startup?: StartupMode;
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
  const { language, versionsKept, statuses, shortcuts, startup, recentProjects, ...extra } = data;
  const seen = new Set<string>();
  const list: StatusDef[] = [];
  for (const s of Array.isArray(statuses) ? statuses : []) {
    const id = isMap(s) ? s['id'] : typeof s === 'string' ? s : undefined;
    if (typeof id !== 'string' || id === '' || seen.has(id)) continue;
    seen.add(id);
    const name = isMap(s) && typeof s['name'] === 'string' && s['name'] !== '' ? s['name'] : undefined;
    list.push({ id, ...(name === undefined ? {} : { name }) });
  }
  return {
    language: typeof language === 'string' && language !== '' ? language : DEFAULT_SETTINGS.language,
    versionsKept: typeof versionsKept === 'number' && Number.isInteger(versionsKept) && versionsKept >= 0 ? versionsKept : DEFAULT_KEEP,
    statuses: Array.isArray(statuses) ? list : DEFAULT_STATUSES,
    shortcuts: isMap(shortcuts) ? Object.fromEntries(Object.entries(shortcuts).filter(([, v]) => typeof v === 'string')) as Record<string, string> : {},
    startup: startup === 'last-project' ? 'last-project' : 'home',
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
    statuses: settings.statuses.map((s) => (s.name === undefined ? { id: s.id } : { id: s.id, name: s.name })),
    shortcuts: Object.keys(settings.shortcuts).length === 0 ? undefined : Object.fromEntries(Object.entries(settings.shortcuts).sort(([a], [b]) => (a < b ? -1 : 1))),
    startup: settings.startup,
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
  if (patch.statuses !== undefined) {
    if (!Array.isArray(patch.statuses)) throw new WyonError('invalid', 'statuses must be a list');
    const seen = new Set<string>();
    const list: StatusDef[] = [];
    for (const s of patch.statuses) {
      if (typeof s?.id !== 'string' || s.id.trim() === '') throw new WyonError('invalid', 'every status needs an id');
      const id = s.id.trim();
      if (seen.has(id)) throw new WyonError('invalid', `duplicate status: ${id}`);
      seen.add(id);
      const name = typeof s.name === 'string' ? s.name.trim() : '';
      list.push(name === '' ? { id } : { id, name });
    }
    next = { ...next, statuses: list };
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
  return next;
}

/** Puts a project first in the recent list, once. */
export function rememberRecent(settings: AppSettings, project: RecentProject): AppSettings {
  const rest = settings.recentProjects.filter((r) => r.folder !== project.folder);
  return { ...settings, recentProjects: [project, ...rest].slice(0, MAX_RECENT_PROJECTS) };
}
