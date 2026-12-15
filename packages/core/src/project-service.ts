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
import { DEFAULT_LANGUAGE, FORMAT_VERSION, parseMeta, serializeMeta, type ProjectMeta } from './meta';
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
  OrderRelation,
  Placement,
  PlanView,
  PlanViewNode,
  ProjectOps,
  RepairResult,
  SectionPatch,
  Selection,
  SheetPatch,
  SheetSummary,
  TextPatch,
  TextSummary,
  TimelineView,
} from './ops';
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
import { serializeSheet, type Sheet } from './sheet';
import { fieldDefs, findField, fieldValueProblem, isSheetType, referencedIds } from './sheet-types';
import { clearRelations, layoutTimeline, placeBetween, setRelation, type TimelineEntry } from './timeline';
import { serializeText, type WyonText } from './text';

export interface ProjectDeps {
  /** Source of identifiers (T40: random). Replaced in tests. */
  readonly newId?: () => string;
  /** Clock. Replaced in tests. */
  readonly now?: () => Date;
}

/** Writes a file only when its content changes (T40). Returns true when it wrote. */
export async function writeIfChanged(store: ProjectStore, path: string, content: string): Promise<boolean> {
  if ((await store.exists(path)) && (await store.read(path)) === content) {
    return false;
  }
  await store.write(path, content);
  return true;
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

  private constructor(
    private readonly store: ProjectStore,
    deps: ProjectDeps,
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
    const meta: ProjectMeta = { format: FORMAT_VERSION, title, language, extra: {}, readIssues: [] };
    await store.write(PLAN_FILE, serializePlan(emptyPlan()));
    await store.write(META_FILE, serializeMeta(meta));
    return new ProjectService(store, deps);
  }

  /** Opens a project and runs the consistency check. The check never stops the opening (D55). */
  static async open(
    store: ProjectStore,
    deps: ProjectDeps = {},
  ): Promise<{ service: ProjectService; meta: ProjectMeta; report: ConsistencyReport }> {
    const loaded = await loadProject(store);
    return { service: new ProjectService(store, deps), meta: loaded.meta, report: checkLoaded(loaded) };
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
      const sheets = await loadFolder(this.store, SHEETS_DIR, parseSheetFile, []);
      return sortByTitle(
        sheets.map(({ path, value }) => ({ id: value.id, type: value.type, title: value.title, ...(value.status === undefined ? {} : { status: value.status }), tags: value.tags, path })),
      );
    });
  }

  getSheet(id: string): Promise<Sheet> {
    return this.serial(async () => (await this.find<Sheet>('sheet', id)).value);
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
      return sheet;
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
      let sheet = value;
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
      return sheet;
    });
  }

  deleteSheet(id: string): Promise<void> {
    return this.serial(async () => {
      const { path } = await this.find<Sheet>('sheet', id);
      await this.store.remove(path);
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
      const content = serializeText({ ...value, body: normalizeBody(needText(body, 'body')) });
      return { changed: await writeIfChanged(this.store, path, content) };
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
