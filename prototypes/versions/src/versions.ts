import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { DEFAULT_MERGE_GAP, diffHunks, diffStats, type DiffStats, type Hunk } from './diff';

export const DEFAULT_KEEP = 10;

export interface VersionEntry extends DiffStats {
  /** File name without extension, e.g. 2026-12-15T10-42-07-123. */
  readonly id: string;
  readonly savedAt: Date;
}

/** `.versions/<text id>/` next to the versioned file (T10). */
export function versionsDir(textFile: string, textId: string): string {
  return join(textFile, '..', '.versions', textId);
}

function stamp(date: Date): string {
  return date.toISOString().replace(/[:.]/g, '-').replace(/Z$/, '');
}

function parseStamp(id: string): Date {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})-(\d{3})$/.exec(id);
  return m ? new Date(`${m[1]}T${m[2]}:${m[3]}:${m[4]}.${m[5]}Z`) : new Date(NaN);
}

async function ids(dir: string): Promise<string[]> {
  try {
    return (await readdir(dir)).filter((f) => f.endsWith('.md')).map((f) => f.slice(0, -3)).sort();
  } catch {
    return [];
  }
}

/**
 * Called when the author leaves the text (D72). Saves a full readable snapshot of `content`,
 * unless it is identical to the last version. Keeps only the `keep` most recent versions.
 * Returns the new version id, or null when nothing was saved.
 */
export async function saveVersion(
  textFile: string,
  textId: string,
  content: string,
  now = new Date(),
  keep = DEFAULT_KEEP,
): Promise<string | null> {
  const dir = versionsDir(textFile, textId);
  const existing = await ids(dir);
  if (existing.length > 0 && (await readFile(join(dir, `${existing[existing.length - 1]}.md`), 'utf8')) === content) {
    return null;
  }
  await mkdir(dir, { recursive: true });
  let id = stamp(now);
  while (existing.includes(id)) {
    id = stamp(new Date(parseStamp(id).getTime() + 1));
  }
  await writeFile(join(dir, `${id}.md`), content, 'utf8');
  const all = [...existing, id];
  if (keep > 0 && all.length > keep) {
    for (const old of all.slice(0, all.length - keep)) {
      await rm(join(dir, `${old}.md`));
    }
  }
  return id;
}

export async function readVersion(textFile: string, textId: string, id: string): Promise<string> {
  return readFile(join(versionsDir(textFile, textId), `${id}.md`), 'utf8');
}

/** Newest first. Counts are computed on read, nothing is stored (T10). Added/removed are relative to the current text. */
export async function listVersions(textFile: string, textId: string, current: string): Promise<VersionEntry[]> {
  const dir = versionsDir(textFile, textId);
  const result: VersionEntry[] = [];
  for (const id of (await ids(dir)).reverse()) {
    const old = await readFile(join(dir, `${id}.md`), 'utf8');
    // from the version to the current text: what the author added / removed since then
    result.push({ id, savedAt: parseStamp(id), ...diffStats(old, current) });
  }
  return result;
}

export async function compareWithCurrent(
  textFile: string,
  textId: string,
  id: string,
  current: string,
  mergeGap = DEFAULT_MERGE_GAP,
): Promise<Hunk[]> {
  return diffHunks(await readVersion(textFile, textId, id), current, mergeGap);
}
