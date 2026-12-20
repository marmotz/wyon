import { parse } from 'yaml';
import type { Problem } from './consistency';
import { dumpYaml, readFrontMatter, writeFrontMatter } from './front-matter';
import { INBOX_DIR, TRASH_DIR } from './inbox';
import { META_FILE, PLAN_FILE, SHEETS_DIR, TEXTS_DIR } from './loader';
import { FORMAT_VERSION, parseMeta, serializeMeta } from './meta';
import { emptyPlan, parsePlan, serializePlan } from './plan';
import type { ProjectStore } from './ports';
import { avatarImagePath, parseSheet, serializeSheet } from './sheet';
import { isSheetType } from './sheet-types';
import { parseText, serializeText } from './text';

/** Copies of the files as they were before a repair, one folder per repair. */
export const REPAIR_BACKUP_DIR = '.wyon-repair';

type Data = Record<string, unknown>;

export interface RepairContext {
  readonly store: ProjectStore;
  readonly newId: () => string;
  /** Names the backup folder of this repair. */
  readonly stamp: string;
  /** Paths rewritten so far. */
  readonly written: Set<string>;
}

const isData = (v: unknown): v is Data => typeof v === 'object' && v !== null && !Array.isArray(v);
const DIRS = [SHEETS_DIR, TEXTS_DIR, INBOX_DIR, TRASH_DIR];
const ORDER_KEYS = ['after', 'before', 'same-time'] as const;
const MIRROR = { after: 'before', before: 'after', 'same-time': 'same-time' } as const;

async function write(ctx: RepairContext, path: string, content: string): Promise<void> {
  if (await ctx.store.exists(path)) {
    const previous = await ctx.store.read(path);
    if (previous === content) return;
    // The first copy of a repair is the original: later writes of the same repair must not replace it.
    const backup = `${REPAIR_BACKUP_DIR}/${ctx.stamp}/${path}`;
    if (!(await ctx.store.exists(backup))) await ctx.store.write(backup, previous);
  }
  await ctx.store.write(path, content);
  ctx.written.add(path);
}

/** Rewrites the header of a file; `change` edits the raw mapping, so nothing else is reformatted away. */
async function editHeader(ctx: RepairContext, path: string, change: (data: Data) => void): Promise<void> {
  const front = readFrontMatter(await ctx.store.read(path));
  if (!front) return;
  const data: Data = structuredClone({ ...front.data });
  change(data);
  await write(ctx, path, writeFrontMatter(data, front.body));
}

/** Drops a key holding nothing anymore. */
function setList(data: Data, key: string, list: readonly unknown[]): void {
  if (list.length === 0) delete data[key];
  else data[key] = list;
}

function filterList(data: Data, key: string, keep: (item: unknown, index: number) => boolean): void {
  const value = data[key];
  if (Array.isArray(value)) setList(data, key, value.filter(keep));
}

/** Removes `target` from a value holding one identifier or a list of them (possibly of mappings keyed `text`). */
function dropReference(data: Data, key: string, target: string): void {
  if (data[key] === target) delete data[key];
  else filterList(data, key, (item) => item !== target && !(isData(item) && item['text'] === target));
}

const linksTo = (item: unknown, id: string): boolean => isData(item) && item['to'] === id;

/** Paths of the sheets and texts, by identifier (the first one wins, as in the check). */
async function paths(store: ProjectStore): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  for (const dir of [TEXTS_DIR, SHEETS_DIR]) {
    for (const name of await store.list(dir)) {
      if (!name.endsWith('.md')) continue;
      const id = readFrontMatter(await store.read(`${dir}/${name}`))?.data['id'];
      if (typeof id === 'string' && !result.has(id)) result.set(id, `${dir}/${name}`);
    }
  }
  return result;
}

/** Edits the raw mapping of plan.yaml. */
async function editPlan(ctx: RepairContext, change: (data: Data) => void): Promise<void> {
  const data: unknown = parse(await ctx.store.read(PLAN_FILE));
  if (!isData(data)) return;
  change(data);
  await write(ctx, PLAN_FILE, dumpYaml(data));
}

/** Walks the raw plan; `visit` returns false to drop an entry. */
function walkPlan(items: unknown, visit: (node: Data) => boolean): unknown {
  if (!Array.isArray(items)) return items;
  return items.filter((node) => {
    if (!isData(node)) return true;
    if (!visit(node)) return false;
    if (node['items'] !== undefined) node['items'] = walkPlan(node['items'], visit);
    return true;
  });
}

async function fixUnreadable(ctx: RepairContext, path: string, reason: string): Promise<void> {
  const source = await ctx.store.read(path);
  if (reason === 'no id') {
    await editHeader(ctx, path, (data) => {
      // The identifier comes first, as in every file WYON writes.
      const rest = { ...data };
      for (const key of Object.keys(data)) delete data[key];
      delete rest['id'];
      Object.assign(data, { id: ctx.newId() }, rest);
    });
    return;
  }
  // No header can be read: a new one is put above, the whole former content is kept as the body.
  const title = path.slice(path.lastIndexOf('/') + 1).replace(/\.md$/, '');
  await write(ctx, path, writeFrontMatter({ id: ctx.newId(), title }, source));
}

/** Rewrites what the readers ignored or could not use in a header value. */
async function fixReadIssue(ctx: RepairContext, path: string, field: string): Promise<void> {
  if (path === META_FILE) {
    const meta = parseMeta(await ctx.store.read(path));
    if (!meta) return;
    const extra = { ...meta.extra };
    delete extra[field];
    // Invalid statuses are left out by the reader, so writing what was read removes them.
    await write(ctx, path, serializeMeta({ ...meta, extra }));
    return;
  }
  if (path === PLAN_FILE) {
    const source = await ctx.store.read(path);
    if (field === PLAN_FILE) {
      await write(ctx, path, serializePlan(emptyPlan()));
      return;
    }
    const [, section, key] = /\/([^/]+)\.([^./]+)$/.exec(field) ?? [];
    if (section !== undefined && key !== undefined) {
      await editPlan(ctx, (data) => {
        walkPlan(data['items'], (node) => {
          if (node['section'] === section) delete node[key];
          return true;
        });
      });
      return;
    }
    await write(ctx, path, serializePlan(parsePlan(source)));
    return;
  }
  const source = await ctx.store.read(path);
  const parsed = path.startsWith(`${TEXTS_DIR}/`) ? parseText(source) : parseSheet(source);
  if ('error' in parsed) return;
  const entity = 'text' in parsed ? parsed.text : parsed.sheet;
  if (entity.extra[field] !== undefined) {
    // The unusable value was kept aside: removing it is the fix.
    await editHeader(ctx, path, (data) => delete data[field]);
  } else {
    // Only some items were ignored: writing what was read removes them.
    await write(ctx, path, 'text' in parsed ? serializeText(parsed.text) : serializeSheet(parsed.sheet));
  }
}

async function fixDuplicateId(ctx: RepairContext, id: string, keep: number): Promise<void> {
  // Same order as the check claims identifiers: sheets, texts, sections, notes.
  const holders: ({ path: string } | { section: number })[] = [];
  const inDir = async (dir: string): Promise<void> => {
    for (const name of await ctx.store.list(dir)) {
      const path = `${dir}/${name}`;
      if (name.endsWith('.md') && readFrontMatter(await ctx.store.read(path))?.data['id'] === id) holders.push({ path });
    }
  };
  await inDir(SHEETS_DIR);
  await inDir(TEXTS_DIR);
  if (await ctx.store.exists(PLAN_FILE)) {
    const data: unknown = parse(await ctx.store.read(PLAN_FILE));
    let seen = 0;
    if (isData(data)) walkPlan(data['items'], (node) => (node['section'] === id && holders.push({ section: seen++ }), true));
  }
  await inDir(INBOX_DIR);
  await inDir(TRASH_DIR);
  // From the last one, so that the section indexes stay valid while renaming.
  for (let i = holders.length - 1; i >= 0; i--) {
    if (i === keep) continue;
    const holder = holders[i]!;
    const next = ctx.newId();
    if ('path' in holder) {
      await editHeader(ctx, holder.path, (data) => {
        data['id'] = next;
        const avatar = data['avatar'];
        if (isData(avatar) && avatar['image'] === avatarImagePath(id)) data['avatar'] = { image: avatarImagePath(next) };
      });
      if (holder.path.startsWith(`${SHEETS_DIR}/`) && (await ctx.store.exists(avatarImagePath(id)))) {
        await ctx.store.writeBytes(avatarImagePath(next), await ctx.store.readBytes(avatarImagePath(id)));
      }
    } else {
      await editPlan(ctx, (data) => {
        let seen = 0;
        walkPlan(data['items'], (node) => {
          if (node['section'] === id && seen++ === holder.section) node['section'] = next;
          return true;
        });
      });
    }
  }
}

/** Removes every order relation between two elements, on both sides. */
async function removeRelation(ctx: RepairContext, a: string, b: string): Promise<void> {
  const byId = await paths(ctx.store);
  for (const [from, to] of [[a, b], [b, a]] as const) {
    const path = byId.get(from);
    if (path) await editHeader(ctx, path, (data) => ORDER_KEYS.forEach((key) => dropReference(data, key, to)));
  }
}

/** Saves a copy of every file of the project before a change that touches its meaning as a whole. */
async function backUpAll(ctx: RepairContext): Promise<void> {
  const files = [META_FILE, PLAN_FILE];
  for (const dir of DIRS) files.push(...(await ctx.store.list(dir)).map((name) => `${dir}/${name}`));
  for (const file of files) {
    if (await ctx.store.exists(file)) await ctx.store.write(`${REPAIR_BACKUP_DIR}/${ctx.stamp}/${file}`, await ctx.store.read(file));
  }
}

/**
 * Applies the repair of one problem found by the check. `choice` is one of the problem's `choices` when its repair
 * needs the author to decide. Every file rewritten is copied to {@link REPAIR_BACKUP_DIR} first.
 */
export async function applyFix(ctx: RepairContext, problem: Problem, choice?: string): Promise<void> {
  const path = problem.path!;
  const id = problem.entityId!;
  const other = problem.related?.[0]!;
  const field = problem.field!;
  switch (problem.kind) {
    case 'unreadable-file':
      return fixUnreadable(ctx, path, String(problem.params?.['reason']));
    case 'format-newer': {
      await backUpAll(ctx);
      const meta = parseMeta(await ctx.store.read(META_FILE));
      if (meta) await write(ctx, META_FILE, serializeMeta({ ...meta, format: FORMAT_VERSION }));
      return;
    }
    case 'duplicate-id':
      return fixDuplicateId(ctx, id, Number(choice));
    case 'unknown-type':
      if (!isSheetType(choice)) return;
      return editHeader(ctx, path, (data) => (data['type'] = choice));
    case 'unknown-field':
      return editHeader(ctx, path, (data) => delete data[field]);
    case 'invalid-value':
      if (path === META_FILE || path === PLAN_FILE || problem.fromReader) return fixReadIssue(ctx, path, field);
      return editHeader(ctx, path, (data) => delete data[field]);
    case 'broken-link':
      return editHeader(ctx, path, (data) => filterList(data, 'links', (item) => !linksTo(item, other)));
    case 'broken-reference':
      return editHeader(ctx, path, (data) => (field === 'order' ? [...ORDER_KEYS] : [field]).forEach((key) => dropReference(data, key, other)));
    case 'self-link':
      return editHeader(ctx, path, (data) => filterList(data, 'links', (item) => !linksTo(item, id)));
    case 'duplicate-link':
      return editHeader(ctx, path, (data) => {
        const seen = new Set<unknown>();
        filterList(data, 'links', (item) => !isData(item) || (!seen.has(item['to']) && !!seen.add(item['to'])));
      });
    case 'missing-reverse': {
      const target = (await paths(ctx.store)).get(other);
      if (!target) return;
      return editHeader(ctx, target, (data) => {
        const links = Array.isArray(data['links']) ? data['links'] : [];
        if (!links.some((item) => linksTo(item, id))) data['links'] = [...links, { to: id }];
      });
    }
    case 'order-missing-reverse': {
      const byId = await paths(ctx.store);
      const own = readFrontMatter(await ctx.store.read(byId.get(id)!))?.data ?? {};
      const target = byId.get(other);
      if (!target) return;
      return editHeader(ctx, target, (data) => {
        for (const key of ORDER_KEYS) {
          const declared = own[key];
          if (!Array.isArray(declared) || !declared.includes(other)) continue;
          const list = Array.isArray(data[MIRROR[key]]) ? (data[MIRROR[key]] as unknown[]) : [];
          if (!list.includes(id)) data[MIRROR[key]] = [...list, id];
        }
      });
    }
    case 'order-self-reference':
      return editHeader(ctx, path, (data) => ORDER_KEYS.forEach((key) => dropReference(data, key, id)));
    case 'order-conflict': {
      const [a, b] = (choice ?? '').split('|');
      if (a && b) await removeRelation(ctx, a, b);
      return;
    }
    case 'plan-unknown-text':
      return editPlan(ctx, (data) => (data['items'] = walkPlan(data['items'], (node) => node['text'] !== id)));
    case 'plan-duplicate-node':
      return editPlan(ctx, (data) => {
        let seen = 0;
        data['items'] = walkPlan(data['items'], (node) => node['text'] !== id || seen++ === 0);
      });
  }
}
