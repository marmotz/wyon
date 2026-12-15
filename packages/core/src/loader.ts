import { WyonError } from './errors';
import { INBOX_DIR, TRASH_DIR, parseNote, type Note } from './inbox';
import { parseMeta, type ProjectMeta } from './meta';
import { emptyPlan, parsePlan, type Plan } from './plan';
import type { ProjectStore } from './ports';
import { parseSheet, type Sheet } from './sheet';
import { parseText, type WyonText } from './text';

export const META_FILE = 'wyon.yaml';
export const PLAN_FILE = 'plan.yaml';
export const SHEETS_DIR = 'fiches';
export const TEXTS_DIR = 'textes';

export interface UnreadableFile {
  readonly path: string;
  readonly reason: string;
}

export interface Loaded<T> {
  readonly path: string;
  readonly value: T;
}

/** Everything read from the project folder, tolerantly. */
export interface LoadedProject {
  readonly meta: ProjectMeta;
  readonly plan: Plan;
  readonly sheets: readonly Loaded<Sheet>[];
  readonly texts: readonly Loaded<WyonText>[];
  readonly notes: readonly Loaded<Note>[];
  readonly trash: readonly Loaded<Note>[];
  readonly unreadable: readonly UnreadableFile[];
}

export async function loadFolder<T>(
  store: ProjectStore,
  dir: string,
  parse: (source: string) => { value: T } | { error: string },
  unreadable: UnreadableFile[],
): Promise<Loaded<T>[]> {
  const names = (await store.list(dir)).filter((n) => n.endsWith('.md'));
  const results = await Promise.all(
    names.map(async (name) => {
      const path = `${dir}/${name}`;
      try {
        return { path, parsed: parse(await store.read(path)) };
      } catch (error) {
        return { path, parsed: { error: `cannot be read: ${(error as Error).message}` } };
      }
    }),
  );
  const loaded: Loaded<T>[] = [];
  for (const { path, parsed } of results) {
    if ('error' in parsed) {
      unreadable.push({ path, reason: parsed.error });
    } else {
      loaded.push({ path, value: parsed.value });
    }
  }
  return loaded;
}

export const parseSheetFile = (source: string): { value: Sheet } | { error: string } => {
  const r = parseSheet(source);
  return 'sheet' in r ? { value: r.sheet } : r;
};
export const parseTextFile = (source: string): { value: WyonText } | { error: string } => {
  const r = parseText(source);
  return 'text' in r ? { value: r.text } : r;
};
export const parseNoteFile = (source: string): { value: Note } | { error: string } => {
  const r = parseNote(source);
  return 'note' in r ? { value: r.note } : r;
};

/** Reads wyon.yaml (required, T9), plan.yaml, and every sheet, text and note. Never fails on a bad entity (D23). */
export async function loadProject(store: ProjectStore): Promise<LoadedProject> {
  if (!(await store.exists(META_FILE))) {
    throw new WyonError('not-a-project', `no ${META_FILE}: not a WYON project`);
  }
  const meta = parseMeta(await store.read(META_FILE));
  if (!meta) {
    throw new WyonError('not-a-project', `${META_FILE} is not readable`);
  }
  const plan = (await store.exists(PLAN_FILE)) ? parsePlan(await store.read(PLAN_FILE)) : emptyPlan();
  const unreadable: UnreadableFile[] = [];
  const [sheets, texts, notes, trash] = await Promise.all([
    loadFolder(store, SHEETS_DIR, parseSheetFile, unreadable),
    loadFolder(store, TEXTS_DIR, parseTextFile, unreadable),
    loadFolder(store, INBOX_DIR, parseNoteFile, unreadable),
    loadFolder(store, TRASH_DIR, parseNoteFile, unreadable),
  ]);
  unreadable.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  return { meta, plan, sheets, texts, notes, trash, unreadable };
}
