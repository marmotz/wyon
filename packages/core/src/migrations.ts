import type { LegacyStatus } from './app-settings';
import { WyonError } from './errors';
import { INBOX_DIR, TRASH_DIR } from './inbox';
import { META_FILE, PLAN_FILE, SHEETS_DIR, TEXTS_DIR, parseSheetFile, parseTextFile } from './loader';
import { FORMAT_VERSION, parseMeta, serializeMeta, type ProjectMeta, type ProjectStatus } from './meta';
import type { ProjectStore } from './ports';
import { autoColor } from './status-colors';

/** App data a migration may read (never write). Extensible. */
export interface MigrationAppData {
  readonly statuses: readonly LegacyStatus[];
}

export interface MigrationContext {
  /** Read/write access to the project being migrated. */
  readonly store: ProjectStore;
  /** Read-only data of the app (for example the statuses). */
  readonly app: MigrationAppData;
}

/** Upgrades a project from format `from` to `from + 1`. Must be idempotent: a crash replays it. */
export interface Migration {
  readonly from: number;
  readonly run: (ctx: MigrationContext) => Promise<void>;
}

const DEFAULT_COLORS: Readonly<Record<string, string>> = { todo: 'orange', done: 'green' };

/** Ids of the statuses carried by the texts and the sheets of the project, in path order. */
async function carriedStatuses(store: ProjectStore): Promise<string[]> {
  const ids: string[] = [];
  for (const [dir, parse] of [
    [SHEETS_DIR, parseSheetFile],
    [TEXTS_DIR, parseTextFile],
  ] as const) {
    for (const name of (await store.list(dir)).filter((n) => n.endsWith('.md')).sort()) {
      const parsed = parse(await store.read(`${dir}/${name}`));
      if ('value' in parsed && parsed.value.status !== undefined && parsed.value.status !== '') {
        ids.push(parsed.value.status);
      }
    }
  }
  return ids;
}

/** Format 1 to 2: the statuses (with a colour) move from the app settings into `wyon.yaml` (D84). */
export const migrateStatuses: Migration = {
  from: 1,
  run: async ({ store, app }) => {
    const meta = parseMeta(await store.read(META_FILE));
    if (meta === null) {
      throw new WyonError('not-a-project', `${META_FILE} is not readable`);
    }
    // Replayed after a crash: keep what is already there, only add what is missing.
    const statuses: ProjectStatus[] = [...(meta.statuses ?? [])];
    const wanted = ['todo', 'done', ...(await carriedStatuses(store))];
    for (const id of wanted) {
      if (statuses.some((s) => s.id === id)) {
        continue;
      }
      const name = app.statuses.find((s) => s.id === id)?.name;
      const defaultColor = DEFAULT_COLORS[id];
      const color = defaultColor ?? autoColor(statuses.map((s) => s.color));
      const label = name ?? (defaultColor === undefined ? id : undefined);
      statuses.push({ id, ...(label === undefined ? {} : { name: label }), color });
    }
    const next: ProjectMeta = { ...meta, statuses };
    await store.write(META_FILE, serializeMeta(next));
  },
};

/** Every known migration. */
export const MIGRATIONS: readonly Migration[] = [migrateStatuses];

export interface MigrateOptions {
  /** Migrations to use instead of {@link MIGRATIONS} (tests). */
  readonly migrations?: readonly Migration[];
  /** Format to reach instead of {@link FORMAT_VERSION} (tests). */
  readonly target?: number;
}

export interface MigrationResult {
  /** Whether at least one step ran. */
  readonly migrated: boolean;
  readonly from: number;
  readonly to: number;
  /** Folder holding the copy of the project taken before the migration. Only when `migrated`. */
  readonly backupPath?: string;
}

/** Folder (inside the project) holding the pre-migration copy. Only the last one is kept. */
export const BACKUP_DIR = '.wyon-backup';
/** File of the backup holding the format the project had before the migration. */
export const BACKUP_FORMAT_FILE = `${BACKUP_DIR}/FORMAT`;

/** Project-root files that are backed up. */
const BACKUP_ROOT_FILES: readonly string[] = [META_FILE, PLAN_FILE];
/** Folders that are backed up (`versions` is left out: it already is a history). `list` is not recursive. */
const BACKUP_DIRS: readonly string[] = [SHEETS_DIR, TEXTS_DIR, INBOX_DIR, TRASH_DIR];

const join = (dir: string, name: string): string => (name === '' ? dir : dir === '' ? name : `${dir}/${name}`);

/** Files of the project, by folder, as `list` sees them (root and every backed up folder). */
async function snapshot(store: ProjectStore): Promise<Map<string, string[]>> {
  const result = new Map<string, string[]>();
  for (const dir of ['', ...BACKUP_DIRS]) {
    result.set(dir, await store.list(dir));
  }
  return result;
}

/** Replaces `.wyon-backup/` by a copy of the project as it is now. */
async function backUp(store: ProjectStore, before: Map<string, string[]>, format: number): Promise<void> {
  for (const dir of ['', ...BACKUP_DIRS]) {
    const backupDir = join(BACKUP_DIR, dir);
    for (const name of await store.list(backupDir)) {
      await store.remove(join(backupDir, name));
    }
  }
  for (const dir of ['', ...BACKUP_DIRS]) {
    for (const name of before.get(dir) ?? []) {
      if (dir === '' && !BACKUP_ROOT_FILES.includes(name)) {
        continue;
      }
      await store.write(join(BACKUP_DIR, join(dir, name)), await store.read(join(dir, name)));
    }
  }
  await store.write(BACKUP_FORMAT_FILE, String(format));
}

/** Puts the project back as {@link backUp} saw it: rewrites the saved files, removes the ones created since. */
async function restore(store: ProjectStore, before: Map<string, string[]>): Promise<void> {
  for (const dir of ['', ...BACKUP_DIRS]) {
    const known = new Set(before.get(dir) ?? []);
    for (const name of await store.list(dir)) {
      if (!known.has(name)) {
        await store.remove(join(dir, name));
      }
    }
    for (const name of known) {
      if (dir === '' && !BACKUP_ROOT_FILES.includes(name)) {
        continue;
      }
      await store.write(join(dir, name), await store.read(join(BACKUP_DIR, join(dir, name))));
    }
  }
}

const reason = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/**
 * Upgrades the project to the current format, one step at a time. `wyon.yaml` is rewritten last:
 * an old `format` in it means "migration to replay". A project already up to date, or newer, is untouched.
 */
export async function migrateProject(
  store: ProjectStore,
  app: MigrationAppData,
  opts: MigrateOptions = {},
): Promise<MigrationResult> {
  const migrations = opts.migrations ?? MIGRATIONS;
  const target = opts.target ?? FORMAT_VERSION;
  if (!(await store.exists(META_FILE))) {
    throw new WyonError('not-a-project', `${META_FILE} not found`);
  }
  const meta = parseMeta(await store.read(META_FILE));
  if (meta === null) {
    throw new WyonError('not-a-project', `${META_FILE} is not readable`);
  }
  const from = meta.format;
  if (from >= target) {
    return { migrated: false, from, to: from };
  }
  const steps: Migration[] = [];
  for (let version = from; version < target; version++) {
    const step = migrations.find((m) => m.from === version);
    if (step === undefined) {
      throw new WyonError('migration-failed', `no migration from format ${version} to ${version + 1}`);
    }
    steps.push(step);
  }
  const before = await snapshot(store);
  try {
    await backUp(store, before, from);
  } catch (error) {
    throw new WyonError('migration-failed', `backup before the migration failed: ${reason(error)}`);
  }
  const ctx: MigrationContext = { store, app };
  try {
    for (const step of steps) {
      await step.run(ctx);
    }
    // A step may have rewritten wyon.yaml: bump the format on what it left.
    const current = parseMeta(await store.read(META_FILE)) ?? meta;
    await store.write(META_FILE, serializeMeta({ ...current, format: target }));
  } catch (error) {
    try {
      await restore(store, before);
    } catch (restoreError) {
      throw new WyonError(
        'migration-failed',
        `migration failed (${reason(error)}) and the restore failed (${reason(restoreError)}): ` +
          `restore the project by hand from ${BACKUP_DIR}/`,
      );
    }
    throw new WyonError('migration-failed', `migration failed, project restored: ${reason(error)}`);
  }
  return { migrated: true, from, to: target, backupPath: BACKUP_DIR };
}
