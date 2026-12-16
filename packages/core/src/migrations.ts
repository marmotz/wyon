import type { StatusDef } from './app-settings';
import { WyonError } from './errors';
import { META_FILE } from './loader';
import { FORMAT_VERSION, parseMeta, serializeMeta } from './meta';
import type { ProjectStore } from './ports';

/** App data a migration may read (never write). Extensible. */
export interface MigrationAppData {
  readonly statuses: readonly StatusDef[];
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

/** Every known migration. Empty until the first format change ships. */
export const MIGRATIONS: readonly Migration[] = [];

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
}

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
  const ctx: MigrationContext = { store, app };
  for (const step of steps) {
    await step.run(ctx);
  }
  await store.write(META_FILE, serializeMeta({ ...meta, format: target }));
  return { migrated: true, from, to: target };
}
