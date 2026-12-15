import { DEFAULT_MERGE_GAP, diffHunks, diffStats, type DiffStats, type Hunk } from './diff';

/**
 * What versions need from the outside world. Paths use `/` and are relative to the project folder.
 * The shell implements it with `fs`, tests implement it in memory.
 */
export interface VersionStore {
  /** Names of the files directly inside `dir`, in any order. A missing folder gives an empty list. */
  list(dir: string): Promise<string[]>;
  read(path: string): Promise<string>;
  /** Creates missing parent folders. */
  write(path: string, content: string): Promise<void>;
  remove(path: string): Promise<void>;
}

export const DEFAULT_KEEP = 10;

export interface VersionEntry extends DiffStats {
  /** File name without extension, e.g. 2026-12-15T10-42-07-123. */
  readonly id: string;
  readonly savedAt: Date;
}

/** `.versions/<text id>/` next to the versioned file (T10). */
export function versionsDir(textFile: string, textId: string): string {
  const slash = textFile.lastIndexOf('/');
  const parent = slash < 0 ? '' : textFile.slice(0, slash + 1);
  return `${parent}.versions/${textId}`;
}

const versionPath = (textFile: string, textId: string, id: string): string => `${versionsDir(textFile, textId)}/${id}.md`;

function stamp(date: Date): string {
  return date.toISOString().replace(/[:.]/g, '-').replace(/Z$/, '');
}

export function parseStamp(id: string): Date {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})-(\d{3})$/.exec(id);
  return m ? new Date(`${m[1]}T${m[2]}:${m[3]}:${m[4]}.${m[5]}Z`) : new Date(NaN);
}

async function ids(store: VersionStore, dir: string): Promise<string[]> {
  return (await store.list(dir))
    .filter((f) => f.endsWith('.md'))
    .map((f) => f.slice(0, -3))
    .sort();
}

/**
 * Called when the author leaves the text (D72). Saves a full readable snapshot of `content`,
 * unless it is identical to the last version. Keeps only the `keep` most recent versions (0 = all).
 * Returns the new version id, or null when nothing was saved.
 */
export async function saveVersion(
  store: VersionStore,
  textFile: string,
  textId: string,
  content: string,
  now = new Date(),
  keep = DEFAULT_KEEP,
): Promise<string | null> {
  const existing = await ids(store, versionsDir(textFile, textId));
  const last = existing[existing.length - 1];
  if (last !== undefined && (await store.read(versionPath(textFile, textId, last))) === content) {
    return null;
  }
  let id = stamp(now);
  // two saves in the same millisecond must not overwrite each other
  while (existing.includes(id)) {
    id = stamp(new Date(parseStamp(id).getTime() + 1));
  }
  await store.write(versionPath(textFile, textId, id), content);
  const all = [...existing, id].sort();
  if (keep > 0 && all.length > keep) {
    for (const old of all.slice(0, all.length - keep)) {
      await store.remove(versionPath(textFile, textId, old));
    }
  }
  return id;
}

export function readVersion(store: VersionStore, textFile: string, textId: string, id: string): Promise<string> {
  return store.read(versionPath(textFile, textId, id));
}

/**
 * Newest first. Counts are computed on read, nothing is stored (T10). Added/removed are what the author
 * added / removed between that version and the current text.
 */
export async function listVersions(store: VersionStore, textFile: string, textId: string, current: string): Promise<VersionEntry[]> {
  const result: VersionEntry[] = [];
  for (const id of (await ids(store, versionsDir(textFile, textId))).reverse()) {
    const old = await readVersion(store, textFile, textId, id);
    result.push({ id, savedAt: parseStamp(id), ...diffStats(old, current) });
  }
  return result;
}

export async function compareWithCurrent(
  store: VersionStore,
  textFile: string,
  textId: string,
  id: string,
  current: string,
  mergeGap = DEFAULT_MERGE_GAP,
): Promise<Hunk[]> {
  return diffHunks(await readVersion(store, textFile, textId, id), current, mergeGap);
}
