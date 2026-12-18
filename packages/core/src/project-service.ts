import { applyChange } from './feedback/apply';
import {
  FEEDBACK_DIR,
  itemsFromImport,
  parseRound,
  serializeRound,
  type FeedbackFilter,
  type FeedbackItem,
  type FeedbackRound,
  type FeedbackRoundSummary,
  type FeedbackStatus,
} from './feedback/model';
import { buildBook } from './export/book';
import type { ExchangeEngine } from './export/engine';
import {
  EXPORT_FORMATS,
  FOOTNOTE_PLACEMENTS,
  footnotePlacement,
  runExport,
  type ExportArtifact,
  type ExportRequest,
} from './export/export';
import { deleteExportSnapshot, listExportSnapshots, loadExportSnapshot, saveExportSnapshot } from './export/snapshots';
import {
  EMPTY_PROGRESS,
  PROGRESS_FILE,
  applyGoalsPatch,
  buildProgress,
  dayEntry,
  logWords,
  parseProgress,
  serializeProgress,
  type DayEntry,
  type DayLog,
  type GoalsPatch,
  type ProgressFile,
  type ProgressView,
} from './progress';
import { countWords } from './body';
import { applyTextRules } from './typography/rules';
import { neutralProfile, profileFromRecord, profileToRecord } from './typography/record';
import type { TypographyProfile } from './typography/profile';
import { DEFAULT_KEEP, versionsDir, applyHunks, compareWithCurrent, listVersions, parseStamp, readVersion, saveVersion } from './versions';
import type { PreviousComment } from '@wyon/exchange';
import { buildTimelineEntries, checkLoaded, type ConsistencyReport } from './consistency';
import { WyonError } from './errors';
import { normalizeBody } from './front-matter';
import { freshId, randomId } from './ids';
import { INBOX_DIR, TRASH_DIR, noteExcerpt, noteTitle, serializeNote, type Note } from './inbox';
import { repairLinks, type LinkedSheet, type SheetLink } from './links';
import {
  META_FILE,
  PLAN_FILE,
  SHEETS_DIR,
  TEXTS_DIR,
  loadFolder,
  loadProject,
  parseNoteFile,
  parseSheetFile,
  parseTextFile,
  type Loaded,
  type LoadedProject,
} from './loader';
import { DEFAULT_LANGUAGE, DEFAULT_PROJECT_STATUSES, FORMAT_VERSION, parseMeta, projectStatuses, serializeMeta, type ProjectMeta, type ProjectStatus } from './meta';
import { isStatusColor, STATUS_COLORS } from './status-colors';
import type {
  ClassifyResult,
  ClassifyTarget,
  CreateProjectInput,
  CreateSectionInput,
  CreateSheetInput,
  CreateTextInput,
  DeleteSectionMode,
  LinkLabels,
  MetaPatch,
  NoteSummary,
  CalendarRange,
  ExportSnapshotSummary,
  FeedbackAcceptOptions,
  FeedbackReplyInput,
  OrderRelation,
  Placement,
  PlanView,
  ProgressGoalsView,
  ProjectProfile,
  ProjectSettings,
  ProjectSettingsPatch,
  RestoreResult,
  TextVersionComparison,
  TextVersionSummary,
  TypographyResult,
  PlanViewNode,
  ProjectOps,
  RepairResult,
  SectionPatch,
  Selection,
  SheetAvatarInput,
  SheetPatch,
  SheetSummary,
  TextPatch,
  TextSummary,
  TimelineView,
} from './ops';
import { migrateProject, type MigrateOptions, type MigrationAppData } from './migrations';
import { joinPath, slugify } from './paths';
import {
  emptyPlan,
  flattenPlan,
  insertNode,
  liftChildren,
  locate,
  moveNode,
  parsePlan,
  removeNode,
  serializePlan,
  updateSection,
  type Plan,
  type PlanNode,
  type PlanSection,
} from './plan';
import type { ProjectStore } from './ports';
import { avatarImagePath, serializeSheet, type Sheet } from './sheet';
import { fieldDefs, findField, fieldValueProblem, isSheetType, referencedIds } from './sheet-types';
import { clearRelations, layoutTimeline, placeBetween, setRelation, type TimelineEntry } from './timeline';
import { serializeText, type WyonText } from './text';

export interface ProjectDeps {
  /** Source of identifiers (T40: random). Replaced in tests. */
  readonly newId?: () => string;
  /** Clock. Replaced in tests. */
  readonly now?: () => Date;
  /** How many versions to keep for each text, 0 for all. The shell reads the global setting (D30). Default 10. */
  readonly keepVersions?: () => number | Promise<number>;
  /** Starting profile for a language, used while the project has no profile of its own (T32). */
  readonly starterProfile?: (language: string) => Promise<TypographyProfile | null>;
  /** Format writers and the Word reader. Without it, exports and Word import are refused. */
  readonly exchange?: ExchangeEngine;
  /** App data read (never written) by the format migrations, such as the status list. Without it, migrations see none. */
  readonly migrationData?: () => Promise<MigrationAppData>;
  /** Replaces the migration list and target format. Tests only. */
  readonly migrate?: MigrateOptions;
}

/** Set on the result of `open` when the project was upgraded to the current format. */
export interface MigrationNotice {
  readonly from: number;
  readonly to: number;
  /** Folder (inside the project) holding the copy taken before the migration. */
  readonly backupPath: string;
}

/** Writes a file only when its content changes (T40). Returns true when it wrote. */
export async function writeIfChanged(store: ProjectStore, path: string, content: string): Promise<boolean> {
  if ((await store.exists(path)) && (await store.read(path)) === content) {
    return false;
  }
  await store.write(path, content);
  return true;
}

const AVATAR_COLOR = /^#[0-9a-f]{6}$/;
const AVATAR_MAX_BYTES = 64 * 1024;
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function isPng(bytes: Uint8Array): boolean {
  return bytes.length >= PNG_SIGNATURE.length && PNG_SIGNATURE.every((b, i) => bytes[i] === b);
}

function invalid(message: string): WyonError {
  return new WyonError('invalid', message);
}

function needText(value: unknown, what: string): string {
  if (typeof value !== 'string') {
    throw invalid(`${what} must be text`);
  }
  return value;
}

function needId(value: unknown, what = 'identifier'): string {
  if (typeof value !== 'string' || value === '') {
    throw invalid(`${what} must be a non-empty text`);
  }
  return value;
}

function needStringList(value: unknown, what: string): string[] {
  if (!Array.isArray(value) || !value.every((v) => typeof v === 'string' && v !== '')) {
    throw invalid(`${what} must be a list of non-empty texts`);
  }
  return [...new Set(value as string[])];
}

/** Sets (string) or clears (null, empty) an optional text property, leaving it alone when undefined. */
function setOptional<T extends object>(target: T, key: string, value: string | null | undefined, what: string): T {
  if (value === undefined) {
    return target;
  }
  const copy = { ...target } as Record<string, unknown>;
  if (value === null || value === '') {
    delete copy[key];
  } else {
    copy[key] = needText(value, what);
  }
  return copy as T;
}

function sortByTitle<T extends { title: string; id: string }>(list: T[]): T[] {
  return list.sort((a, b) => a.title.localeCompare(b.title) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

function sameList(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

function noteSummary(note: Note): NoteSummary {
  return {
    id: note.id,
    created: note.created,
    ...(note.deleted === undefined ? {} : { deleted: note.deleted }),
    title: noteTitle(note.body),
    excerpt: noteExcerpt(note.body),
  };
}

/** Splits the first non-empty line (the title) from the rest. */
function splitTitle(text: string): { title: string; rest: string } {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const first = lines.findIndex((l) => l.trim() !== '');
  if (first === -1) {
    return { title: '', rest: '' };
  }
  const title = lines[first].replace(/^\s*#+\s*/, '').trim();
  return { title, rest: lines.slice(first + 1).join('\n').replace(/^\n+/, '') };
}

/**
 * The use cases of the project (create, open, sheets, plan, texts, inbox, check) on top of a
 * {@link ProjectStore}. Reading is tolerant, writing is deterministic and strict. Operations run one
 * at a time, so rapid calls (continuous save) never interleave their reads and writes.
 */
export class ProjectService implements ProjectOps {
  private tail: Promise<unknown> = Promise.resolve();
  private readonly paths = { sheet: new Map<string, string>(), text: new Map<string, string>() };
  private readonly newId: () => string;
  private readonly now: () => Date;
  /** Words written since this project was opened (session goal). */
  private session: DayLog = { added: 0, removed: 0 };

  private constructor(
    private readonly store: ProjectStore,
    private readonly deps: ProjectDeps,
  ) {
    this.newId = deps.newId ?? randomId;
    this.now = deps.now ?? (() => new Date());
  }

  /** Creates the project marker and an empty plan. Refuses to overwrite an existing project. */
  static async create(store: ProjectStore, input: CreateProjectInput, deps: ProjectDeps = {}): Promise<ProjectService> {
    const title = needText(input.title, 'title').trim();
    if (title === '') {
      throw invalid('a project needs a title');
    }
    const language = input.language === undefined ? DEFAULT_LANGUAGE : needText(input.language, 'language').trim();
    if (language === '') {
      throw invalid('language cannot be empty');
    }
    if (await store.exists(META_FILE)) {
      throw new WyonError('project-exists', `${META_FILE} already exists here`);
    }
    const meta: ProjectMeta = { format: FORMAT_VERSION, title, language, statuses: DEFAULT_PROJECT_STATUSES, extra: {}, readIssues: [] };
    await store.write(PLAN_FILE, serializePlan(emptyPlan()));
    await store.write(META_FILE, serializeMeta(meta));
    return new ProjectService(store, deps);
  }

  /** Opens a project and runs the consistency check. The check never stops the opening (D55). */
  static async open(
    store: ProjectStore,
    deps: ProjectDeps = {},
  ): Promise<{ service: ProjectService; meta: ProjectMeta; report: ConsistencyReport; migrated?: MigrationNotice; adopted?: number }> {
    let migrated: MigrationNotice | undefined;
    const raw = (await store.exists(META_FILE)) ? parseMeta(await store.read(META_FILE)) : null;
    if (raw !== null && raw.format < (deps.migrate?.target ?? FORMAT_VERSION)) {
      const app = deps.migrationData === undefined ? { statuses: [] } : await deps.migrationData();
      const result = await migrateProject(store, app, deps.migrate);
      if (result.migrated && result.backupPath !== undefined) {
        migrated = { from: result.from, to: result.to, backupPath: result.backupPath };
      }
    }
    const service = new ProjectService(store, deps);
    // Before the check, so the report already sees the sheets the notes became.
    const adopted = raw === null ? 0 : await service.adoptNotes();
    const loaded = await loadProject(store);
    return {
      service,
      meta: loaded.meta,
      report: checkLoaded(loaded),
      ...(migrated === undefined ? {} : { migrated }),
      ...(adopted === 0 ? {} : { adopted }),
    };
  }

  // ---------- plumbing ----------

  private serial<T>(work: () => Promise<T>): Promise<T> {
    const run = this.tail.then(work, work);
    this.tail = run.catch(() => undefined);
    return run;
  }

  private load(): Promise<LoadedProject> {
    return loadProject(this.store);
  }

  private async writePlan(plan: Plan): Promise<void> {
    await writeIfChanged(this.store, PLAN_FILE, serializePlan(plan));
  }

  private async readPlan(): Promise<Plan> {
    return (await this.store.exists(PLAN_FILE)) ? parsePlan(await this.store.read(PLAN_FILE)) : emptyPlan();
  }

  private async freePath(dir: string, title: string, id: string): Promise<string> {
    const stem = slugify(title, 'untitled');
    for (let n = 1; ; n++) {
      const name = n === 1 ? stem : `${stem}-${n}`;
      const path = joinPath(dir, `${name}.md`);
      if (!(await this.store.exists(path))) {
        return path;
      }
      if (n > 1000) {
        return joinPath(dir, `${stem}-${id}.md`);
      }
    }
  }

  private allIds(project: LoadedProject): Set<string> {
    return new Set([
      ...project.sheets.map((s) => s.value.id),
      ...project.texts.map((t) => t.value.id),
      ...project.notes.map((n) => n.value.id),
      ...project.trash.map((n) => n.value.id),
      ...flattenPlan(project.plan.items).map((e) => e.node.id),
    ]);
  }

  /** Finds a sheet or a text file by id: through the path cache, else by scanning the folder. */
  private async find<T extends { id: string }>(
    kind: 'sheet' | 'text',
    id: string,
  ): Promise<Loaded<T>> {
    needId(id);
    const cache = this.paths[kind];
    const parse = (kind === 'sheet' ? parseSheetFile : parseTextFile) as (s: string) => { value: T } | { error: string };
    const cached = cache.get(id);
    if (cached !== undefined) {
      try {
        const parsed = parse(await this.store.read(cached));
        if ('value' in parsed && parsed.value.id === id) {
          return { path: cached, value: parsed.value };
        }
      } catch {
        // moved or removed outside WYON: rescan below
      }
    }
    cache.clear();
    const all = await loadFolder(this.store, kind === 'sheet' ? SHEETS_DIR : TEXTS_DIR, parse, []);
    let found: Loaded<T> | undefined;
    for (const item of all) {
      if (!cache.has(item.value.id)) {
        cache.set(item.value.id, item.path);
      }
      if (!found && item.value.id === id) {
        found = item;
      }
    }
    if (!found) {
      throw new WyonError('not-found', `no ${kind} ${id}`);
    }
    return found;
  }

  private async findNote(id: string, dir: string): Promise<Loaded<Note>> {
    needId(id);
    const path = joinPath(dir, `${id}.md`);
    if (await this.store.exists(path)) {
      const parsed = parseNoteFile(await this.store.read(path));
      if ('value' in parsed) {
        return { path, value: parsed.value };
      }
    }
    const all = await loadFolder(this.store, dir, parseNoteFile, []);
    const found = all.find((n) => n.value.id === id);
    if (!found) {
      throw new WyonError('not-found', `no note ${id}`);
    }
    return found;
  }

  private async saveSheet(path: string, sheet: Sheet): Promise<void> {
    await writeIfChanged(this.store, path, serializeSheet(sheet));
    this.paths.sheet.set(sheet.id, path);
  }

  private async saveTextFile(path: string, text: WyonText): Promise<void> {
    await writeIfChanged(this.store, path, serializeText(text));
    this.paths.text.set(text.id, path);
  }

  // ---------- project ----------

  getMeta(): Promise<ProjectMeta> {
    return this.serial(async () => (await this.load()).meta);
  }

  updateMeta(patch: MetaPatch): Promise<ProjectMeta> {
    return this.serial(async () => {
      let meta = (await this.load()).meta;
      if (patch.title !== undefined) {
        const title = needText(patch.title, 'title').trim();
        if (title === '') throw invalid('a project needs a title');
        meta = { ...meta, title };
      }
      if (patch.language !== undefined) {
        const language = needText(patch.language, 'language').trim();
        if (language === '') throw invalid('language cannot be empty');
        meta = { ...meta, language };
      }
      meta = setOptional(meta, 'footnotes', patch.footnotes, 'footnotes');
      if (patch.typographyProfile !== undefined) {
        const { typographyProfile: _dropped, ...rest } = meta;
        meta = patch.typographyProfile === null ? (rest as ProjectMeta) : { ...meta, typographyProfile: patch.typographyProfile };
      }
      await writeIfChanged(this.store, META_FILE, serializeMeta(meta));
      return meta;
    });
  }

  check(): Promise<ConsistencyReport> {
    return this.serial(async () => checkLoaded(await this.load()));
  }

  repair(): Promise<RepairResult> {
    return this.serial(async () => {
      const project = await this.load();
      let rewritten = 0;
      const firstSheets = new Map<string, Loaded<Sheet>>();
      for (const s of project.sheets) if (!firstSheets.has(s.value.id)) firstSheets.set(s.value.id, s);
      const before: LinkedSheet[] = [...firstSheets.values()].map((s) => ({ id: s.value.id, links: s.value.links }));
      for (const fixed of repairLinks(before)) {
        const original = firstSheets.get(fixed.id)!;
        if (!sameList(original.value.links.map((l) => l.to), fixed.links.map((l) => l.to))) {
          await this.saveSheet(original.path, { ...original.value, links: fixed.links });
          rewritten++;
        }
      }
      rewritten += await this.rewriteOrder(project, (entries) => addMissingRelations(entries));
      return { filesRewritten: rewritten };
    });
  }

  // ---------- sheets ----------

  listSheets(): Promise<SheetSummary[]> {
    return this.serial(async () => {
      const loaded = await loadFolder(this.store, SHEETS_DIR, parseSheetFile, []);
      const sheets = await Promise.all(loaded.map(async ({ path, value }) => ({ path, value: await this.withLiveAvatar(value) })));
      return sortByTitle(
        sheets.map(({ path, value }) => ({ id: value.id, type: value.type, title: value.title, ...(value.status === undefined ? {} : { status: value.status }), tags: value.tags, ...(value.avatar === undefined ? {} : { avatar: value.avatar }), path })),
      );
    });
  }

  getSheet(id: string): Promise<Sheet> {
    return this.serial(async () => {
      const { path, value } = await this.find<Sheet>('sheet', id);
      return this.stamped(path, await this.withLiveAvatar(value));
    });
  }

  /** The sheet with the time its file was last saved, when the store knows it. */
  private async stamped(path: string, sheet: Sheet): Promise<Sheet> {
    const updatedAt = await this.store.modifiedAt?.(path);
    if (updatedAt === undefined) {
      const { updatedAt: _stale, ...rest } = sheet;
      return rest;
    }
    return { ...sheet, updatedAt };
  }

  /** Drops an image avatar whose file no longer exists, without writing anything. */
  private async withLiveAvatar(sheet: Sheet): Promise<Sheet> {
    if (sheet.avatar === undefined || !('image' in sheet.avatar)) return sheet;
    if (await this.store.exists(sheet.avatar.image)) return sheet;
    const { avatar: _gone, ...rest } = sheet;
    return rest;
  }

  createSheet(input: CreateSheetInput): Promise<Sheet> {
    return this.serial(() => this.createSheetNow(input));
  }

  private async createSheetNow(input: CreateSheetInput): Promise<Sheet> {
    {
      if (!isSheetType(input.type)) {
        throw invalid(`unknown sheet type: ${String(input.type)}`);
      }
      const project = await this.load();
      const id = freshId(this.allIds(project), this.newId);
      const title = input.title === undefined ? '' : needText(input.title, 'title').trim();
      let sheet: Sheet = {
        id,
        type: input.type,
        title,
        tags: input.tags === undefined ? [] : needStringList(input.tags, 'tags'),
        links: [],
        appearances: [],
        fields: {},
        body: input.body === undefined ? '' : normalizeBody(needText(input.body, 'body')),
        extra: {},
        readIssues: [],
      };
      sheet = setOptional(sheet, 'status', input.status, 'status');
      sheet = this.applySheetPatch(sheet, { fields: input.fields, appearances: input.appearances }, project);
      const path = await this.freePath(SHEETS_DIR, title, id);
      await this.saveSheet(path, sheet);
      return this.stamped(path, sheet);
    }
  }

  /** Validates and applies the content part of a patch (strict writing). */
  private applySheetPatch(sheet: Sheet, patch: Pick<SheetPatch, 'fields' | 'appearances'>, project: LoadedProject): Sheet {
    let result = sheet;
    if (patch.fields !== undefined) {
      if (!isSheetType(sheet.type)) {
        throw invalid('this sheet has no known type: its fields cannot be edited');
      }
      const fields: Record<string, unknown> = { ...result.fields };
      const sheetIds = new Set(project.sheets.map((s) => s.value.id));
      const textIds = new Set(project.texts.map((t) => t.value.id));
      for (const [name, value] of Object.entries(patch.fields)) {
        const def = findField(sheet.type, name);
        if (!def) {
          throw invalid(`${name} is not a field of a ${sheet.type} sheet`);
        }
        if (def.kind === 'entities') {
          throw invalid(`${name} is an order relation: use setOrderRelation, which writes both sides`);
        }
        if (value === null) {
          delete fields[name];
          continue;
        }
        const problem = fieldValueProblem(def, value);
        if (problem) {
          throw invalid(`${name}: ${problem}`);
        }
        const refs = referencedIds(def, value);
        for (const ref of refs.sheets) {
          if (!sheetIds.has(ref) || ref === sheet.id) throw invalid(`${name}: no sheet ${ref}`);
        }
        for (const ref of refs.texts) {
          if (!textIds.has(ref)) throw invalid(`${name}: no text ${ref}`);
        }
        fields[name] = Array.isArray(value) ? [...new Set(value as unknown[])] : value;
      }
      result = { ...result, fields };
    }
    if (patch.appearances !== undefined) {
      const textIds = new Set(project.texts.map((t) => t.value.id));
      const appearances = patch.appearances.map((a) => {
        const text = needId(a.text, 'appearance text');
        if (!textIds.has(text)) throw invalid(`appearances: no text ${text}`);
        return a.planned ? { text, planned: true } : { text };
      });
      result = { ...result, appearances };
    }
    return result;
  }

  updateSheet(id: string, patch: SheetPatch): Promise<Sheet> {
    return this.serial(async () => {
      const { path, value } = await this.find<Sheet>('sheet', id);
      let sheet = await this.withLiveAvatar(value);
      if (patch.type !== undefined) {
        if (!isSheetType(patch.type)) throw invalid(`unknown sheet type: ${String(patch.type)}`);
        sheet = { ...sheet, type: patch.type };
      }
      if (patch.title !== undefined) sheet = { ...sheet, title: needText(patch.title, 'title').trim() };
      sheet = setOptional(sheet, 'status', patch.status, 'status');
      if (patch.tags !== undefined) sheet = { ...sheet, tags: needStringList(patch.tags, 'tags') };
      if (patch.body !== undefined) sheet = { ...sheet, body: normalizeBody(needText(patch.body, 'body')) };
      if (patch.fields !== undefined || patch.appearances !== undefined) {
        sheet = this.applySheetPatch(sheet, patch, await this.load());
      }
      await this.saveSheet(path, sheet);
      return this.stamped(path, sheet);
    });
  }

  setSheetAvatar(id: string, avatar: SheetAvatarInput | null): Promise<Sheet> {
    return this.serial(async () => {
      const { path, value } = await this.find<Sheet>('sheet', id);
      const imagePath = avatarImagePath(id);
      const { avatar: _previous, ...bare } = value;
      let sheet: Sheet = bare;
      if (avatar === null) {
        await this.removeAvatarImage(imagePath);
      } else if (typeof avatar !== 'object' || ('color' in avatar) === ('image' in avatar)) {
        throw invalid('avatar: expected { color } or { image }');
      } else if ('color' in avatar) {
        if (typeof avatar.color !== 'string' || !AVATAR_COLOR.test(avatar.color)) throw invalid('avatar color: expected #rrggbb');
        await this.removeAvatarImage(imagePath);
        sheet = { ...bare, avatar: { color: avatar.color } };
      } else {
        const bytes = avatar.image;
        if (!(bytes instanceof Uint8Array) || !isPng(bytes)) throw invalid('avatar image: expected a PNG');
        if (bytes.length > AVATAR_MAX_BYTES) throw invalid(`avatar image: ${bytes.length} bytes, at most ${AVATAR_MAX_BYTES}`);
        // File first, front matter second: a stop in between leaves a harmless orphan, never a dangling reference.
        await this.store.writeBytes(imagePath, bytes);
        sheet = { ...bare, avatar: { image: imagePath } };
      }
      await this.saveSheet(path, sheet);
      return this.stamped(path, sheet);
    });
  }

  getSheetAvatarImage(id: string): Promise<Uint8Array | null> {
    return this.serial(async () => {
      const { value } = await this.find<Sheet>('sheet', id);
      const sheet = await this.withLiveAvatar(value);
      if (sheet.avatar === undefined || !('image' in sheet.avatar)) return null;
      return this.store.readBytes(sheet.avatar.image);
    });
  }

  private async removeAvatarImage(path: string): Promise<void> {
    if (await this.store.exists(path)) await this.store.remove(path);
  }

  deleteSheet(id: string): Promise<void> {
    return this.serial(async () => {
      const { path } = await this.find<Sheet>('sheet', id);
      await this.store.remove(path);
      await this.removeAvatarImage(avatarImagePath(id));
      this.paths.sheet.delete(id);
      await this.stripReferences(id);
    });
  }

  linkSheets(a: string, b: string, labels: LinkLabels = {}): Promise<void> {
    return this.serial(async () => {
      needId(a);
      needId(b);
      if (a === b) throw invalid('a sheet cannot be linked to itself');
      const first = await this.find<Sheet>('sheet', a);
      const second = await this.find<Sheet>('sheet', b);
      const withLink = (sheet: Sheet, to: string, label: string | null | undefined): Sheet => {
        const existing = sheet.links.find((l) => l.to === to);
        const next = label === undefined ? existing?.label : label === null || label === '' ? undefined : needText(label, 'label');
        const link: SheetLink = next === undefined ? { to } : { to, label: next };
        return { ...sheet, links: [...sheet.links.filter((l) => l.to !== to), link] };
      };
      // Not atomic between the two files: a cut in between leaves a one-sided link, which the check detects and repair fixes (T16).
      await this.saveSheet(first.path, withLink(first.value, b, labels.fromA));
      await this.saveSheet(second.path, withLink(second.value, a, labels.fromB));
    });
  }

  unlinkSheets(a: string, b: string): Promise<void> {
    return this.serial(async () => {
      for (const [from, to] of [[a, b], [b, a]] as const) {
        const { path, value } = await this.find<Sheet>('sheet', from);
        if (value.links.some((l) => l.to === to)) {
          await this.saveSheet(path, { ...value, links: value.links.filter((l) => l.to !== to) });
        }
      }
    });
  }

  /** Removes every reference to a deleted entity from the other files, so the interface leaves no dangling reference. */
  private async stripReferences(removed: string): Promise<void> {
    const project = await this.load();
    for (const { path, value: sheet } of project.sheets) {
      let next = sheet;
      if (sheet.links.some((l) => l.to === removed)) {
        next = { ...next, links: next.links.filter((l) => l.to !== removed) };
      }
      if (sheet.appearances.some((a) => a.text === removed)) {
        next = { ...next, appearances: next.appearances.filter((a) => a.text !== removed) };
      }
      if (isSheetType(sheet.type)) {
        const fields: Record<string, unknown> = { ...next.fields };
        let changed = false;
        for (const def of fieldDefs(sheet.type)) {
          const value = fields[def.name];
          if (def.kind === 'sheet' || def.kind === 'text-ref') {
            if (value === removed) {
              delete fields[def.name];
              changed = true;
            }
          } else if ((def.kind === 'sheets' || def.kind === 'texts' || def.kind === 'entities') && Array.isArray(value) && value.includes(removed)) {
            const rest = value.filter((v) => v !== removed);
            if (rest.length === 0) delete fields[def.name];
            else fields[def.name] = rest;
            changed = true;
          }
        }
        if (changed) next = { ...next, fields };
      }
      if (next !== sheet) await this.saveSheet(path, next);
    }
    for (const { path, value: text } of project.texts) {
      let next = text;
      if (text.location === removed) {
        const { location: _location, ...rest } = next;
        next = rest as WyonText;
      }
      const strip = (list: readonly string[]): readonly string[] => (list.includes(removed) ? list.filter((v) => v !== removed) : list);
      next = { ...next, characters: strip(next.characters), after: strip(next.after), before: strip(next.before), sameTime: strip(next.sameTime) };
      if (serializeText(next) !== serializeText(text)) await this.saveTextFile(path, next);
    }
  }

  // ---------- plan ----------

  getPlan(): Promise<PlanView> {
    return this.serial(async () => {
      const project = await this.load();
      const texts = new Map<string, Loaded<WyonText>>();
      for (const t of project.texts) if (!texts.has(t.value.id)) texts.set(t.value.id, t);
      const placed = new Set<string>();
      const view = (nodes: readonly PlanNode[]): PlanViewNode[] =>
        nodes.map((node): PlanViewNode => {
          if (node.kind === 'section') {
            return {
              kind: 'section',
              id: node.id,
              title: node.title,
              ...(node.label === undefined ? {} : { label: node.label }),
              ...(node.summary === undefined ? {} : { summary: node.summary }),
              ...(node.notes === undefined ? {} : { notes: node.notes }),
              children: view(node.children),
            };
          }
          placed.add(node.id);
          const text = texts.get(node.id)?.value;
          if (!text) {
            return { kind: 'text', id: node.id, title: '', missing: true };
          }
          return { kind: 'text', id: node.id, title: text.title, ...(text.label === undefined ? {} : { label: text.label }), ...(text.status === undefined ? {} : { status: text.status }) };
        });
      const items = view(project.plan.items);
      const unplaced = [...texts.values()]
        .filter((t) => !placed.has(t.value.id))
        .map((t) => textSummary(t, false));
      return { items, unplaced: sortByTitle(unplaced) };
    });
  }

  createSection(input: CreateSectionInput): Promise<PlanSection> {
    return this.serial(async () => {
      const title = needText(input.title, 'title').trim();
      const project = await this.load();
      const id = freshId(this.allIds(project), this.newId);
      let section: PlanSection = { kind: 'section', id, title, children: [], extra: {} };
      section = setOptional(section, 'label', input.label, 'label');
      section = setOptional(section, 'summary', input.summary, 'summary');
      section = setOptional(section, 'notes', input.notes, 'notes');
      await this.writePlan(insertNode(project.plan, section, input.parentId ?? null, input.index));
      return section;
    });
  }

  updateSection(id: string, patch: SectionPatch): Promise<PlanSection> {
    return this.serial(async () => {
      const plan = await this.readPlan();
      const found = locate(plan.items, needId(id));
      if (!found || found.node.kind !== 'section') {
        throw new WyonError('not-found', `no section ${id}`);
      }
      let updated: PlanSection = found.node;
      if (patch.title !== undefined) updated = { ...updated, title: needText(patch.title, 'title').trim() };
      updated = setOptional(updated, 'label', patch.label, 'label');
      updated = setOptional(updated, 'summary', patch.summary, 'summary');
      updated = setOptional(updated, 'notes', patch.notes, 'notes');
      await this.writePlan(updateSection(plan, id, () => updated));
      return updated;
    });
  }

  deleteSection(id: string, mode: DeleteSectionMode = 'lift'): Promise<void> {
    return this.serial(async () => {
      const plan = await this.readPlan();
      const found = locate(plan.items, needId(id));
      if (!found || found.node.kind !== 'section') {
        throw new WyonError('not-found', `no section ${id}`);
      }
      if (mode === 'lift') {
        await this.writePlan(liftChildren(plan, id));
        return;
      }
      if (mode !== 'cascade') {
        throw invalid(`unknown mode: ${String(mode)}`);
      }
      const doomed = flattenPlan(found.node.children).filter((e) => e.node.kind === 'text').map((e) => e.node.id);
      await this.writePlan(removeNode(plan, id));
      for (const textId of new Set(doomed)) {
        await this.removeTextFile(textId);
      }
    });
  }

  movePlanNode(id: string, placement: Placement): Promise<void> {
    return this.serial(async () => {
      const plan = await this.readPlan();
      needId(id);
      const parentId = placement.parentId ?? null;
      if (locate(plan.items, id)) {
        await this.writePlan(moveNode(plan, id, parentId, placement.index));
        return;
      }
      await this.find<WyonText>('text', id); // a text outside the plan gets placed
      await this.writePlan(insertNode(plan, { kind: 'text', id }, parentId, placement.index));
    });
  }

  detachText(id: string): Promise<void> {
    return this.serial(async () => {
      const plan = await this.readPlan();
      const found = locate(plan.items, needId(id));
      if (!found || found.node.kind !== 'text') {
        throw new WyonError('not-found', `no text ${id} in the plan`);
      }
      await this.writePlan(removeNode(plan, id));
    });
  }

  // ---------- texts ----------

  listTexts(): Promise<TextSummary[]> {
    return this.serial(async () => {
      const project = await this.load();
      const placed = new Set(flattenPlan(project.plan.items).filter((e) => e.node.kind === 'text').map((e) => e.node.id));
      return sortByTitle(project.texts.map((t) => textSummary(t, placed.has(t.value.id))));
    });
  }

  getText(id: string): Promise<WyonText> {
    return this.serial(async () => (await this.find<WyonText>('text', id)).value);
  }

  createText(input: CreateTextInput): Promise<WyonText> {
    return this.serial(() => this.createTextNow(input));
  }

  private async createTextNow(input: CreateTextInput): Promise<WyonText> {
    {
      const project = await this.load();
      const id = freshId(this.allIds(project), this.newId);
      const title = input.title === undefined ? '' : needText(input.title, 'title').trim();
      let text: WyonText = {
        id,
        title,
        characters: [],
        tags: input.tags === undefined ? [] : needStringList(input.tags, 'tags'),
        after: [],
        before: [],
        sameTime: [],
        body: input.body === undefined ? '' : normalizeBody(needText(input.body, 'body')),
        extra: {},
        readIssues: [],
      };
      text = setOptional(text, 'label', input.label, 'label');
      text = setOptional(text, 'status', input.status, 'status');
      text = setOptional(text, 'summary', input.summary, 'summary');
      const plan = input.attach === false ? project.plan : insertNode(project.plan, { kind: 'text', id }, input.parentId ?? null, input.index);
      const path = await this.freePath(TEXTS_DIR, title, id);
      // File first: a crash between the two leaves an unplaced text, never a plan entry without a file.
      await this.saveTextFile(path, text);
      if (plan !== project.plan) await this.writePlan(plan);
      await this.trackWords('', text.body);
      return text;
    }
  }

  updateText(id: string, patch: TextPatch): Promise<WyonText> {
    return this.serial(async () => {
      const { path, value } = await this.find<WyonText>('text', id);
      let text = value;
      if (patch.title !== undefined) text = { ...text, title: needText(patch.title, 'title').trim() };
      for (const key of ['label', 'status', 'summary', 'objective', 'stakes'] as const) {
        text = setOptional(text, key, patch[key], key);
      }
      if (patch.tags !== undefined) text = { ...text, tags: needStringList(patch.tags, 'tags') };
      if (patch.date !== undefined) {
        if (patch.date !== null && patch.date !== '') {
          const problem = fieldValueProblem({ name: 'date', kind: 'date' }, patch.date);
          if (problem) throw invalid(`date: ${problem}`);
        }
        text = setOptional(text, 'date', patch.date, 'date');
      }
      if (patch.location !== undefined || patch.characters !== undefined) {
        const sheetIds = new Set((await loadFolder(this.store, SHEETS_DIR, parseSheetFile, [])).map((s) => s.value.id));
        if (patch.location !== undefined && patch.location !== null && patch.location !== '' && !sheetIds.has(patch.location)) {
          throw invalid(`location: no sheet ${patch.location}`);
        }
        text = setOptional(text, 'location', patch.location, 'location');
        if (patch.characters !== undefined) {
          const characters = needStringList(patch.characters, 'characters');
          for (const c of characters) if (!sheetIds.has(c)) throw invalid(`characters: no sheet ${c}`);
          text = { ...text, characters };
        }
      }
      await this.saveTextFile(path, text);
      return text;
    });
  }

  saveText(id: string, body: string): Promise<{ changed: boolean }> {
    return this.serial(async () => {
      const { path, value } = await this.find<WyonText>('text', id);
      return { changed: await this.writeBody(path, value, needText(body, 'body')) };
    });
  }

  deleteText(id: string): Promise<void> {
    return this.serial(async () => {
      await this.find<WyonText>('text', id);
      await this.writePlan(removeNode(await this.readPlan(), id));
      await this.removeTextFile(id);
    });
  }

  /** Removes a text file, its saved versions (T10) and every reference to it. */
  private async removeTextFile(id: string): Promise<void> {
    let located: Loaded<WyonText> | null = null;
    try {
      located = await this.find<WyonText>('text', id);
    } catch {
      // already gone
    }
    if (located) {
      await this.store.remove(located.path);
    }
    this.paths.text.delete(id);
    const versions = joinPath(TEXTS_DIR, `.versions/${id}`);
    for (const name of await this.store.list(versions)) {
      await this.store.remove(joinPath(versions, name));
    }
    await this.stripReferences(id);
  }

  // ---------- chronological order ----------

  getTimeline(): Promise<TimelineView> {
    return this.serial(async () => {
      const project = await this.load();
      const entries = buildTimelineEntries(project);
      const layout = layoutTimeline(entries);
      const textIds = new Set(project.texts.map((t) => t.value.id));
      const byId = new Map(entries.map((e) => [e.id, e]));
      return {
        columns: layout.columns.map((ids) =>
          ids.map((id) => {
            const entry = byId.get(id)!;
            return { id, title: entry.title, kind: textIds.has(id) ? ('text' as const) : ('sheet' as const), ...(entry.date === undefined ? {} : { date: entry.date }) };
          }),
        ),
        issues: layout.issues,
      };
    });
  }

  /** Applies a pure change to the timeline entries and writes back only the entities that changed. */
  private async rewriteOrder(project: LoadedProject, change: (entries: TimelineEntry[]) => TimelineEntry[]): Promise<number> {
    const before = buildTimelineEntries(project);
    const after = new Map(change(before).map((e) => [e.id, e]));
    const norm = (list: readonly string[] | undefined): string[] => [...new Set(list ?? [])].sort();
    let written = 0;
    const firstText = new Map<string, Loaded<WyonText>>();
    for (const t of project.texts) if (!firstText.has(t.value.id)) firstText.set(t.value.id, t);
    const firstSheet = new Map<string, Loaded<Sheet>>();
    for (const s of project.sheets) if (!firstSheet.has(s.value.id)) firstSheet.set(s.value.id, s);
    for (const old of before) {
      const next = after.get(old.id);
      if (!next) continue;
      if (sameList(norm(old.after), norm(next.after)) && sameList(norm(old.before), norm(next.before)) && sameList(norm(old.sameTime), norm(next.sameTime))) {
        continue;
      }
      const text = firstText.get(old.id);
      if (text) {
        await this.saveTextFile(text.path, { ...text.value, after: norm(next.after), before: norm(next.before), sameTime: norm(next.sameTime) });
      } else {
        const sheet = firstSheet.get(old.id)!;
        const fields: Record<string, unknown> = { ...sheet.value.fields };
        for (const [key, list] of [['after', next.after], ['before', next.before], ['same-time', next.sameTime]] as const) {
          const values = norm(list);
          if (values.length === 0) delete fields[key];
          else fields[key] = values;
        }
        await this.saveSheet(sheet.path, { ...sheet.value, fields });
      }
      written++;
    }
    return written;
  }

  private async changeOrder(ids: string[], change: (entries: TimelineEntry[]) => TimelineEntry[]): Promise<void> {
    const project = await this.load();
    const known = new Set(buildTimelineEntries(project).map((e) => e.id));
    for (const id of ids) {
      if (!known.has(needId(id))) {
        throw new WyonError('not-found', `${id} is neither a text nor an event`);
      }
    }
    await this.rewriteOrder(project, change);
  }

  setOrderRelation(a: string, relation: OrderRelation, b: string): Promise<void> {
    return this.serial(async () => {
      if (a === b) throw invalid('an element cannot be ordered relative to itself');
      if (!['before', 'after', 'same-time'].includes(relation)) throw invalid(`unknown relation: ${String(relation)}`);
      await this.changeOrder([a, b], (entries) => setRelation(entries, a, relation, b));
    });
  }

  placeInChronology(id: string, previous: string | null, next: string | null): Promise<void> {
    return this.serial(async () => {
      if (id === previous || id === next) throw invalid('an element cannot be ordered relative to itself');
      await this.changeOrder([id, ...(previous ? [previous] : []), ...(next ? [next] : [])], (entries) => placeBetween(entries, id, previous, next));
    });
  }

  clearOrderRelations(id: string): Promise<void> {
    return this.serial(async () => {
      await this.changeOrder([id], (entries) => clearRelations(entries, id));
    });
  }

  // ---------- inbox ----------

  captureNote(body = ''): Promise<Note> {
    return this.serial(async () => {
      let id = this.newId();
      for (let attempt = 0; attempt < 100 && ((await this.store.exists(joinPath(INBOX_DIR, `${id}.md`))) || (await this.store.exists(joinPath(TRASH_DIR, `${id}.md`)))); attempt++) {
        id = this.newId();
      }
      const note: Note = { id, created: this.now().toISOString(), body: normalizeBody(needText(body, 'body')), extra: {}, readIssues: [] };
      await this.store.write(joinPath(INBOX_DIR, `${id}.md`), serializeNote(note));
      return note;
    });
  }

  getNote(id: string): Promise<Note> {
    return this.serial(async () => (await this.findNote(id, INBOX_DIR)).value);
  }

  updateNote(id: string, body: string): Promise<Note> {
    return this.serial(async () => {
      const { path, value } = await this.findNote(id, INBOX_DIR);
      const note = { ...value, body: normalizeBody(needText(body, 'body')) };
      await writeIfChanged(this.store, path, serializeNote(note));
      return note;
    });
  }

  listInbox(query?: string): Promise<NoteSummary[]> {
    return this.serial(async () => this.listNotes(INBOX_DIR, query));
  }

  inboxCount(): Promise<number> {
    return this.serial(async () => (await this.store.list(INBOX_DIR)).filter((n) => n.endsWith('.md')).length);
  }

  /**
   * Turns every note left in the inbox into an idea sheet and returns how many sheets it created. An empty
   * note is removed, an unreadable file and the trash are left alone. Safe to replay: the sheet is written
   * before the note goes (see `classifyNote`).
   */
  async adoptNotes(): Promise<number> {
    const notes = await this.serial(async () => loadFolder(this.store, INBOX_DIR, parseNoteFile, []));
    notes.sort((a, b) => (a.value.created < b.value.created ? -1 : a.value.created > b.value.created ? 1 : a.value.id < b.value.id ? -1 : 1));
    let adopted = 0;
    for (const { path, value } of notes) {
      if (value.body.trim() === '') {
        await this.serial(() => this.store.remove(path));
        continue;
      }
      await this.classifyNote(value.id, { kind: 'sheet', type: 'idea' });
      adopted++;
    }
    return adopted;
  }

  private async listNotes(dir: string, query?: string): Promise<NoteSummary[]> {
    const needle = query?.trim().toLowerCase() ?? '';
    const notes = (await loadFolder(this.store, dir, parseNoteFile, [])).map((n) => n.value).filter((n) => needle === '' || n.body.toLowerCase().includes(needle));
    notes.sort((a, b) => (a.created < b.created ? 1 : a.created > b.created ? -1 : a.id < b.id ? 1 : -1));
    return notes.map(noteSummary);
  }

  trashNote(id: string): Promise<void> {
    return this.serial(async () => {
      const { path, value } = await this.findNote(id, INBOX_DIR);
      await this.store.write(joinPath(TRASH_DIR, `${value.id}.md`), serializeNote({ ...value, deleted: this.now().toISOString() }));
      await this.store.remove(path);
    });
  }

  restoreNote(id: string): Promise<void> {
    return this.serial(async () => {
      const { path, value } = await this.findNote(id, TRASH_DIR);
      const { deleted: _deleted, ...restored } = value;
      await this.store.write(joinPath(INBOX_DIR, `${value.id}.md`), serializeNote(restored as Note));
      await this.store.remove(path);
    });
  }

  listTrash(): Promise<NoteSummary[]> {
    return this.serial(async () => this.listNotes(TRASH_DIR));
  }

  deleteNotePermanently(id: string): Promise<void> {
    return this.serial(async () => {
      await this.store.remove((await this.findNote(id, TRASH_DIR)).path);
    });
  }

  emptyTrash(): Promise<number> {
    return this.serial(async () => {
      const names = (await this.store.list(TRASH_DIR)).filter((n) => n.endsWith('.md'));
      for (const name of names) await this.store.remove(joinPath(TRASH_DIR, name));
      return names.length;
    });
  }

  classifyNote(id: string, target: ClassifyTarget, selection?: Selection): Promise<ClassifyResult> {
    return this.serial(async () => {
      const { path, value: note } = await this.findNote(id, INBOX_DIR);
      let chosen = note.body;
      let remainder: string | null = null;
      if (selection !== undefined) {
        const { start, end } = selection;
        if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end > note.body.length || start >= end) {
          throw invalid('invalid selection');
        }
        chosen = note.body.slice(start, end);
        remainder = note.body.slice(0, start) + note.body.slice(end);
      }
      if (chosen.trim() === '') {
        throw invalid('there is nothing to classify in an empty note');
      }
      const { title: firstLine, rest } = splitTitle(chosen);
      const title = target.title !== undefined && target.title.trim() !== '' ? target.title.trim() : firstLine;
      const body = target.title !== undefined && target.title.trim() !== '' ? chosen : rest;
      const created = await this.createFromNote(target, title, body);
      // The element exists: now the note can change. Nothing is lost if a step fails.
      if (remainder !== null && noteTitle(remainder) !== '') {
        await writeIfChanged(this.store, path, serializeNote({ ...note, body: normalizeBody(remainder) }));
        return { ...created, noteKept: true };
      }
      await this.store.remove(path);
      return { ...created, noteKept: false };
    });
  }

  private async createFromNote(target: ClassifyTarget, title: string, body: string): Promise<{ kind: 'sheet' | 'text'; id: string }> {
    if (target.kind === 'sheet') {
      const sheet = await this.createSheetNow({ type: target.type, title, body });
      return { kind: 'sheet', id: sheet.id };
    }
    if (target.kind === 'text') {
      const text = await this.createTextNow({ title, body, parentId: target.parentId, index: target.index });
      return { kind: 'text', id: text.id };
    }
    throw invalid('unknown classification target');
  }

  // ---------- words written (progress) ----------

  /** `YYYY-MM-DD` in the author's time zone. */
  private today(): string {
    const d = this.now();
    const two = (n: number): string => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
  }

  private async readProgress(): Promise<ProgressFile> {
    return (await this.store.exists(PROGRESS_FILE)) ? parseProgress(await this.store.read(PROGRESS_FILE)) : EMPTY_PROGRESS;
  }

  private async writeProgress(file: ProgressFile): Promise<void> {
    const content = serializeProgress(file);
    if (content === '' && !(await this.store.exists(PROGRESS_FILE))) return;
    await writeIfChanged(this.store, PROGRESS_FILE, content);
  }

  /** Logs the words a change added or removed, net of deletions (progress.md). Never fails the save it follows. */
  private async trackWords(before: string, after: string): Promise<void> {
    const from = countWords(before);
    const to = countWords(after);
    if (from === to) return;
    const delta = to - from;
    this.session = delta > 0 ? { added: this.session.added + delta, removed: this.session.removed } : { added: this.session.added, removed: this.session.removed - delta };
    try {
      await this.writeProgress(logWords(await this.readProgress(), this.today(), from, to));
    } catch {
      // the log is a convenience: the text is already safe
    }
  }

  /** Writes new prose for a text: always versioned first by the callers that change it for the author. */
  private async writeBody(path: string, text: WyonText, body: string): Promise<boolean> {
    const next = { ...text, body: normalizeBody(body) };
    const changed = await writeIfChanged(this.store, path, serializeText(next));
    this.paths.text.set(text.id, path);
    if (changed) await this.trackWords(text.body, next.body);
    return changed;
  }

  // ---------- versions of a text (T10, D72 to D74) ----------

  private async keep(): Promise<number> {
    const value = await this.deps.keepVersions?.();
    return value === undefined || !Number.isInteger(value) || value < 0 ? DEFAULT_KEEP : value;
  }

  private async recordVersion(located: Loaded<WyonText>): Promise<string | null> {
    return saveVersion(this.store, located.path, located.value.id, located.value.body, this.now(), await this.keep());
  }

  private async needVersion(located: Loaded<WyonText>, versionId: string): Promise<void> {
    if (typeof versionId !== 'string' || Number.isNaN(parseStamp(versionId).getTime())) {
      throw invalid('not a valid version id');
    }
    if (!(await this.store.exists(`${versionsDirOf(located)}/${versionId}.md`))) {
      throw new WyonError('not-found', `no version ${versionId} of text ${located.value.id}`);
    }
  }

  listTextVersions(textId: string): Promise<TextVersionSummary[]> {
    return this.serial(async () => {
      const located = await this.find<WyonText>('text', textId);
      const entries = await listVersions(this.store, located.path, located.value.id, located.value.body);
      return entries.map((e) => ({ id: e.id, savedAt: e.savedAt.toISOString(), added: e.added, removed: e.removed }));
    });
  }

  recordTextVersion(textId: string): Promise<{ versionId: string | null }> {
    return this.serial(async () => ({ versionId: await this.recordVersion(await this.find<WyonText>('text', textId)) }));
  }

  compareTextVersion(textId: string, versionId: string): Promise<TextVersionComparison> {
    return this.serial(async () => {
      const located = await this.find<WyonText>('text', textId);
      await this.needVersion(located, versionId);
      const { path, value } = located;
      return {
        versionId,
        current: value.body,
        previous: await readVersion(this.store, path, value.id, versionId),
        hunks: await compareWithCurrent(this.store, path, value.id, versionId, value.body),
      };
    });
  }

  restoreTextHunks(textId: string, versionId: string, hunkIndexes: readonly number[]): Promise<RestoreResult> {
    return this.serial(async () => {
      const located = await this.find<WyonText>('text', textId);
      await this.needVersion(located, versionId);
      const hunks = await compareWithCurrent(this.store, located.path, located.value.id, versionId, located.value.body);
      if (!Array.isArray(hunkIndexes) || hunkIndexes.length === 0) {
        throw invalid('choose at least one block to take');
      }
      const chosen = [...new Set(hunkIndexes)].map((i) => {
        if (!Number.isInteger(i) || i < 0 || i >= hunks.length) {
          throw new WyonError('conflict', `no block ${String(i)}: the text changed since the comparison, compare again`);
        }
        return hunks[i];
      });
      // the current prose is recorded first: taking blocks is always reversible
      const savedVersionId = await this.recordVersion(located);
      const body = applyHunks(located.value.body, chosen);
      await this.writeBody(located.path, located.value, body);
      return { body: normalizeBody(body), savedVersionId };
    });
  }

  // ---------- typography (T32, T33) ----------

  private async resolveProfile(meta: ProjectMeta): Promise<ProjectProfile> {
    if (meta.typographyProfile !== undefined) {
      const { profile, warnings } = profileFromRecord(meta.typographyProfile);
      return { profile, embedded: true, warnings };
    }
    const starter = await this.deps.starterProfile?.(meta.language);
    return { profile: starter ?? neutralProfile(meta.language), embedded: false, warnings: [] };
  }

  getProjectProfile(): Promise<ProjectProfile> {
    return this.serial(async () => this.resolveProfile((await this.load()).meta));
  }

  setProjectProfile(profile: TypographyProfile | null): Promise<ProjectProfile> {
    return this.serial(async () => {
      let meta = (await this.load()).meta;
      if (profile === null) {
        const { typographyProfile: _dropped, ...rest } = meta;
        meta = rest as ProjectMeta;
      } else {
        if (typeof profile !== 'object' || typeof profile.text !== 'object' || typeof profile.layout !== 'object') {
          throw invalid('a profile has text rules and a layout');
        }
        // what is stored is exactly what reading it back gives: a bad value is replaced by its default
        meta = { ...meta, typographyProfile: profileToRecord(profileFromRecord(profileToRecord(profile)).profile) };
      }
      await writeIfChanged(this.store, META_FILE, serializeMeta(meta));
      return this.resolveProfile(meta);
    });
  }

  applyProfileToText(textId: string): Promise<TypographyResult> {
    return this.serial(async () => {
      const located = await this.find<WyonText>('text', textId);
      const { profile } = await this.resolveProfile((await this.load()).meta);
      const body = normalizeBody(applyTextRules(located.value.body, profile));
      if (body === located.value.body) {
        return { changed: false, body, savedVersionId: null };
      }
      const savedVersionId = await this.recordVersion(located);
      await this.writeBody(located.path, located.value, body);
      return { changed: true, body, savedVersionId };
    });
  }

  // ---------- per-project settings ----------

  private settingsOf(meta: ProjectMeta): ProjectSettings {
    const author = meta.extra['author'];
    return {
      title: meta.title,
      language: meta.language,
      footnotes: footnotePlacement(meta.footnotes),
      ...(typeof author === 'string' && author !== '' ? { author } : {}),
      statuses: projectStatuses(meta),
    };
  }

  getProjectSettings(): Promise<ProjectSettings> {
    return this.serial(async () => this.settingsOf((await this.load()).meta));
  }

  updateProjectSettings(patch: ProjectSettingsPatch): Promise<ProjectSettings> {
    return this.serial(async () => {
      let meta = (await this.load()).meta;
      if (patch.language !== undefined) {
        const language = needText(patch.language, 'language').trim();
        if (language === '') throw invalid('language cannot be empty');
        meta = { ...meta, language };
      }
      if (patch.footnotes !== undefined) {
        if (!FOOTNOTE_PLACEMENTS.includes(patch.footnotes)) {
          throw invalid(`footnotes must be one of: ${FOOTNOTE_PLACEMENTS.join(', ')}`);
        }
        meta = setOptional(meta, 'footnotes', patch.footnotes === 'page' ? null : patch.footnotes, 'footnotes');
      }
      if (patch.author !== undefined) {
        const { author: _dropped, ...rest } = meta.extra;
        const author = patch.author === null ? '' : needText(patch.author, 'author').trim();
        meta = { ...meta, extra: author === '' ? rest : { ...meta.extra, author } };
      }
      if (patch.statuses !== undefined) {
        const statuses = validateStatuses(patch.statuses);
        const kept = new Set(statuses.map((s) => s.id));
        const project = await this.load();
        const carried = [...project.texts.map((t) => t.value.status), ...project.sheets.map((s) => s.value.status)];
        const removed = [...new Set(carried.filter((id): id is string => id !== undefined && !kept.has(id)))];
        const stillUsed = projectStatuses(meta).filter((s) => removed.includes(s.id));
        const orphan = removed[0];
        if (orphan !== undefined) {
          const label = stillUsed.find((s) => s.id === orphan)?.name ?? orphan;
          throw invalid(`status "${label}" is still used by a text or a sheet and cannot be removed`);
        }
        meta = { ...meta, statuses };
      }
      await writeIfChanged(this.store, META_FILE, serializeMeta(meta));
      return this.settingsOf(meta);
    });
  }

  // ---------- progress ----------

  getProgress(): Promise<ProgressView> {
    return this.serial(async () => {
      const project = await this.load();
      const texts = new Map<string, Loaded<WyonText>>();
      for (const t of project.texts) if (!texts.has(t.value.id)) texts.set(t.value.id, t);
      return buildProgress({ plan: project.plan.items, texts, file: await this.readProgress(), today: this.today(), session: this.session });
    });
  }

  private goalsView(file: ProgressFile): ProgressGoalsView {
    return { ...file.goals, display: file.display };
  }

  getProgressGoals(): Promise<ProgressGoalsView> {
    return this.serial(async () => this.goalsView(await this.readProgress()));
  }

  updateProgressGoals(patch: GoalsPatch): Promise<ProgressGoalsView> {
    return this.serial(async () => {
      const next = applyGoalsPatch(await this.readProgress(), patch);
      await this.writeProgress(next);
      return this.goalsView(next);
    });
  }

  getWritingCalendar(range: CalendarRange = {}): Promise<DayEntry[]> {
    return this.serial(async () => {
      const file = await this.readProgress();
      const to = range.to ?? this.today();
      const from = range.from ?? `${Number(to.slice(0, 4)) - 1}${to.slice(4)}`;
      return Object.keys(file.days)
        .filter((day) => day >= from && day <= to)
        .sort()
        .map((day) => dayEntry(day, file.days[day]));
    });
  }

  // ---------- exports (T21, T25, T24) ----------

  private needEngine(): ExchangeEngine {
    if (!this.deps.exchange) {
      throw new WyonError('invalid', 'exports and Word import are not available here');
    }
    return this.deps.exchange;
  }

  private async loadRounds(): Promise<FeedbackRound[]> {
    const rounds: FeedbackRound[] = [];
    for (const name of await this.store.list(FEEDBACK_DIR)) {
      if (!name.endsWith('.yaml')) continue;
      const round = parseRound(await this.store.read(joinPath(FEEDBACK_DIR, name)));
      if (round) rounds.push(round);
    }
    return rounds.sort((a, b) => (a.importedAt < b.importedAt ? -1 : a.importedAt > b.importedAt ? 1 : a.id < b.id ? -1 : 1));
  }

  /** Earlier comments of the people the file is made for, with the author's replies (D36). */
  private previousComments(rounds: readonly FeedbackRound[], targets: readonly string[], authorName: string): PreviousComment[] {
    const wanted = new Set(targets);
    const out: PreviousComment[] = [];
    let n = 0;
    for (const item of rounds.flatMap((r) => r.items)) {
      if (item.kind !== 'comment' || item.textId === null || !item.anchor || !(wanted.has(item.author) || (item.person !== undefined && wanted.has(item.person)))) {
        continue;
      }
      const id = ++n;
      const date = (value: string): { date?: string } => (value !== '' && !Number.isNaN(new Date(value).getTime()) ? { date: value } : {});
      out.push({ id, textId: item.textId, quote: item.anchor, author: item.author, text: item.text ?? '', ...date(item.date), resolved: item.status !== 'open' });
      for (const reply of item.replies) {
        out.push({ id: ++n, textId: item.textId, quote: item.anchor, author: reply.own ? authorName : reply.author, text: reply.text, ...date(reply.date), parentId: id });
      }
    }
    return out;
  }

  /**
   * Builds an export: the file content, ready for the shell to write where the author chose. A Word export keeps
   * a snapshot in `.exports/` (T24). Not part of {@link ProjectOps}: the bytes never go to the interface.
   */
  buildExport(request: ExportRequest): Promise<ExportArtifact> {
    return this.serial(async () => {
      const engine = this.needEngine();
      if (typeof request !== 'object' || request === null || !EXPORT_FORMATS.includes(request.format)) {
        throw invalid(`format must be one of: ${EXPORT_FORMATS.join(', ')}`);
      }
      if (request.notes !== undefined && !FOOTNOTE_PLACEMENTS.includes(request.notes)) {
        throw invalid(`notes must be one of: ${FOOTNOTE_PLACEMENTS.join(', ')}`);
      }
      const targets = request.targets === undefined ? [] : needStringList(request.targets, 'targets');
      const project = await this.load();
      const texts = new Map<string, Loaded<WyonText>>();
      for (const t of project.texts) if (!texts.has(t.value.id)) texts.set(t.value.id, t);
      const selection = request.selection === undefined ? undefined : needStringList(request.selection, 'selection');
      if (selection) {
        const known = new Set(flattenPlan(project.plan.items).map((e) => e.node.id));
        const unknown = selection.find((id) => !known.has(id));
        if (unknown !== undefined) throw new WyonError('not-found', `nothing to export with id ${unknown}`);
      }
      const book = buildBook(project.plan.items, texts, { ids: selection });
      const settings = this.settingsOf(project.meta);
      const { profile } = await this.resolveProfile(project.meta);
      const rounds = request.format === 'docx' ? await this.loadRounds() : [];
      const known = new Set((await listExportSnapshots(this.store)).map((e) => e.exportId));
      const { artifact, snapshot } = await runExport(engine, {
        request,
        book,
        meta: { title: project.meta.title || 'Untitled', ...(settings.author ? { author: settings.author } : {}), language: project.meta.language },
        profile,
        notes: request.notes ?? settings.footnotes,
        exportId: freshId(known, this.newId),
        previousComments: this.previousComments(rounds, targets, settings.author ?? 'Author'),
        now: this.now(),
      });
      if (artifact.texts === 0) {
        throw invalid('nothing to export: the selection holds no text');
      }
      if (snapshot) {
        await saveExportSnapshot(this.store, snapshot, { format: request.format, targets });
      }
      return artifact;
    });
  }

  listExportSnapshots(): Promise<ExportSnapshotSummary[]> {
    return this.serial(() => listExportSnapshots(this.store));
  }

  deleteExportSnapshot(exportId: string): Promise<void> {
    return this.serial(() => deleteExportSnapshot(this.store, exportId));
  }

  // ---------- Word feedback (D36, D93) ----------

  private roundSummary(round: FeedbackRound, authorCounts?: ReadonlyMap<string, { changes: number; comments: number }>): FeedbackRoundSummary {
    const counts = new Map<string, { changes: number; comments: number }>();
    for (const item of round.items) {
      if (item.author === '') continue;
      const c = counts.get(item.author) ?? { changes: 0, comments: 0 };
      if (item.kind === 'comment') c.comments += 1;
      else c.changes += 1;
      counts.set(item.author, c);
    }
    const names = new Set([...round.authors.map((a) => a.name), ...counts.keys()]);
    return {
      id: round.id,
      importedAt: round.importedAt,
      fileName: round.fileName,
      exportId: round.exportId,
      snapshotUsed: round.snapshotUsed,
      authors: [...names].map((name) => {
        const person = round.authors.find((a) => a.name === name)?.person;
        const c = (authorCounts ?? counts).get(name) ?? { changes: 0, comments: 0 };
        return { name, ...(person === undefined ? {} : { person }), ...c };
      }),
      items: round.items.length,
      open: round.items.filter((i) => i.status === 'open').length,
      unattached: round.items.filter((i) => i.textId === null).length,
    };
  }

  /**
   * Reads an annotated Word file and keeps its feedback in `retours/` (D93). Tracked changes and comments are
   * attached to their text; with the snapshot of the export, untracked edits come as proposals too (T24).
   * Not part of {@link ProjectOps}: the shell reads the file the author chose.
   */
  importWordFeedback(buffer: Uint8Array, fileName: string): Promise<FeedbackRoundSummary> {
    return this.serial(async () => {
      const engine = this.needEngine();
      const exportId = await engine.readDocxExportId(buffer);
      const snapshot = exportId === null ? null : await loadExportSnapshot(this.store, exportId).catch(() => null);
      let result;
      try {
        result = await engine.importDocx(buffer, snapshot);
      } catch (error) {
        throw invalid(`not a readable Word file: ${(error as Error).message}`);
      }
      const project = await this.load();
      const taken = new Set([...this.allIds(project), ...(await this.loadRounds()).map((r) => r.id)]);
      const id = freshId(taken, this.newId);
      const round: FeedbackRound = {
        id,
        importedAt: this.now().toISOString(),
        fileName: typeof fileName === 'string' ? fileName : '',
        exportId: result.exportId,
        snapshotUsed: snapshot !== null && (result.exportId === null || result.exportId === snapshot.exportId),
        authors: result.authors.map((a) => ({ name: a.name })),
        items: itemsFromImport(id, result),
      };
      await this.store.write(joinPath(FEEDBACK_DIR, `${id}.yaml`), serializeRound(round));
      return this.roundSummary(round);
    });
  }

  private async saveRound(round: FeedbackRound): Promise<void> {
    await writeIfChanged(this.store, joinPath(FEEDBACK_DIR, `${round.id}.yaml`), serializeRound(round));
  }

  private async findItem(itemId: string): Promise<{ round: FeedbackRound; item: FeedbackItem }> {
    needId(itemId, 'feedback id');
    for (const round of await this.loadRounds()) {
      const item = round.items.find((i) => i.id === itemId);
      if (item) return { round, item };
    }
    throw new WyonError('not-found', `no feedback ${itemId}`);
  }

  private async updateItem(round: FeedbackRound, item: FeedbackItem, change: Partial<FeedbackItem>): Promise<FeedbackItem> {
    const next: FeedbackItem = { ...item, ...change };
    await this.saveRound({ ...round, items: round.items.map((i) => (i.id === item.id ? next : i)) });
    return next;
  }

  listFeedbackRounds(): Promise<FeedbackRoundSummary[]> {
    return this.serial(async () => (await this.loadRounds()).map((r) => this.roundSummary(r)).reverse());
  }

  listFeedback(filter: FeedbackFilter = {}): Promise<FeedbackItem[]> {
    return this.serial(async () =>
      (await this.loadRounds())
        .filter((r) => filter.roundId === undefined || r.id === filter.roundId)
        .flatMap((r) => r.items)
        .filter(
          (i) =>
            (filter.person === undefined || i.author === filter.person || i.person === filter.person) &&
            (filter.type === undefined || (filter.type === 'comment') === (i.kind === 'comment')) &&
            (filter.status === undefined || i.status === filter.status) &&
            (filter.textId === undefined || i.textId === filter.textId) &&
            (filter.unattached !== true || i.textId === null),
        ),
    );
  }

  mapFeedbackAuthor(roundId: string, author: string, person: string | null): Promise<FeedbackRoundSummary> {
    return this.serial(async () => {
      const round = (await this.loadRounds()).find((r) => r.id === roundId);
      if (!round) throw new WyonError('not-found', `no feedback round ${String(roundId)}`);
      if (!round.authors.some((a) => a.name === author) && !round.items.some((i) => i.author === author)) {
        throw new WyonError('not-found', `no author ${String(author)} in this round`);
      }
      const label = person === null ? '' : needText(person, 'person').trim();
      const authors = round.authors.map((a) => {
        if (a.name !== author) return a;
        return label === '' ? { name: a.name } : { name: a.name, person: label };
      });
      const items = round.items.map((i) => {
        if (i.author !== author) return i;
        const { person: _dropped, ...rest } = i;
        return label === '' ? rest : { ...rest, person: label };
      });
      const next = { ...round, authors, items };
      await this.saveRound(next);
      return this.roundSummary(next);
    });
  }

  acceptFeedback(itemId: string, options: FeedbackAcceptOptions = {}): Promise<FeedbackItem> {
    return this.serial(async () => {
      const { round, item } = await this.findItem(itemId);
      if (item.kind !== 'comment') {
        if (item.textId === null) {
          throw invalid('place this feedback in a text before taking it');
        }
        const located = await this.find<WyonText>('text', item.textId);
        const replacement = options.after === undefined ? item.after ?? '' : needText(options.after, 'after');
        const applied = applyChange(
          located.value.body,
          { prefix: item.prefix ?? '', before: item.before ?? '', ...(item.paragraph === undefined ? {} : { paragraph: item.paragraph }), ...(item.joiner === undefined ? {} : { joiner: item.joiner }) },
          replacement,
        );
        if ('error' in applied) {
          throw new WyonError('conflict', applied.error);
        }
        // a version just before: taking a proposal is always reversible (word-exchange.md)
        await this.recordVersion(located);
        await this.writeBody(located.path, located.value, applied.body);
      }
      return this.updateItem(round, item, { status: 'accepted' });
    });
  }

  private setStatus(itemId: string, status: FeedbackStatus): Promise<FeedbackItem> {
    return this.serial(async () => {
      const { round, item } = await this.findItem(itemId);
      return this.updateItem(round, item, { status });
    });
  }

  refuseFeedback(itemId: string): Promise<FeedbackItem> {
    return this.setStatus(itemId, 'refused');
  }

  resolveFeedback(itemId: string): Promise<FeedbackItem> {
    return this.setStatus(itemId, 'resolved');
  }

  reopenFeedback(itemId: string): Promise<FeedbackItem> {
    return this.setStatus(itemId, 'open');
  }

  replyToFeedback(itemId: string, reply: FeedbackReplyInput): Promise<FeedbackItem> {
    return this.serial(async () => {
      const text = needText(reply?.text, 'reply').trim();
      if (text === '') throw invalid('a reply cannot be empty');
      const { round, item } = await this.findItem(itemId);
      const author = this.settingsOf((await this.load()).meta).author ?? 'Author';
      return this.updateItem(round, item, { replies: [...item.replies, { author, date: this.now().toISOString(), text, own: true }] });
    });
  }

  attachFeedback(itemId: string, textId: string): Promise<FeedbackItem> {
    return this.serial(async () => {
      const { round, item } = await this.findItem(itemId);
      await this.find<WyonText>('text', textId);
      return this.updateItem(round, item, { textId, how: 'manual' });
    });
  }

  deleteFeedbackRound(roundId: string): Promise<void> {
    return this.serial(async () => {
      const round = (await this.loadRounds()).find((r) => r.id === roundId);
      if (!round) throw new WyonError('not-found', `no feedback round ${String(roundId)}`);
      await this.store.remove(joinPath(FEEDBACK_DIR, `${round.id}.yaml`));
    });
  }

}

function textSummary(loaded: Loaded<WyonText>, placed: boolean): TextSummary {
  const t = loaded.value;
  return { id: t.id, title: t.title, ...(t.label === undefined ? {} : { label: t.label }), ...(t.status === undefined ? {} : { status: t.status }), placed, path: loaded.path };
}

/** Writes the missing side of every one-sided relation between existing entities. Deletes nothing. */
function addMissingRelations(entries: TimelineEntry[]): TimelineEntry[] {
  const known = new Set(entries.map((e) => e.id));
  let result = entries;
  for (const entry of entries) {
    for (const other of entry.after ?? []) if (known.has(other) && other !== entry.id) result = setRelation(result, entry.id, 'after', other);
    for (const other of entry.before ?? []) if (known.has(other) && other !== entry.id) result = setRelation(result, entry.id, 'before', other);
    for (const other of entry.sameTime ?? []) if (known.has(other) && other !== entry.id) result = setRelation(result, entry.id, 'same-time', other);
  }
  return result;
}

function versionsDirOf(located: Loaded<WyonText>): string {
  return versionsDir(located.path, located.value.id);
}

function validateStatuses(input: readonly ProjectStatus[]): readonly ProjectStatus[] {
  if (!Array.isArray(input)) throw invalid('statuses must be a list');
  const seen = new Set<string>();
  return input.map((raw, index) => {
    const id = needText(raw?.id, `statuses[${index}].id`).trim();
    if (id === '') throw invalid(`statuses[${index}].id cannot be empty`);
    if (seen.has(id)) throw invalid(`status id "${id}" is used twice`);
    seen.add(id);
    if (!isStatusColor(raw.color)) throw invalid(`statuses[${index}].color must be one of: ${STATUS_COLORS.join(', ')}`);
    const name = raw.name === undefined ? '' : needText(raw.name, `statuses[${index}].name`).trim();
    return { id, ...(name === '' ? {} : { name }), color: raw.color };
  });
}
