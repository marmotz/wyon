import { AI_SKILLS_DIR, readAiSkillsManifest, writeIfChanged, type ProjectStore } from '@wyon/core';
import type { Stats } from 'node:fs';
import { lstat, mkdir, realpath, rm, rmdir, symlink } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { createFsStore, within } from './fs-store';

/** Folder where Claude Code looks for the skills of a project. */
const CLAUDE_SKILLS_DIR = '.claude/skills';

export interface SkillLinkOptions {
  readonly platform?: NodeJS.Platform;
  /** Creates a symbolic link (replaced in tests). */
  readonly link?: (target: string, path: string) => Promise<void>;
}

/**
 * Exposes the installed skills of the project in `.claude/skills/`: one relative link per skill, or a copy where
 * links are not available. `previous` are the files of the manifest before the installation: what is no longer
 * shipped is removed. Only the skills listed by a manifest are touched.
 */
export async function exposeAiSkills(
  folder: string,
  previous: readonly string[],
  { platform = process.platform, link = (target, path) => symlink(target, path, 'dir') }: SkillLinkOptions = {},
): Promise<void> {
  const root = await realpath(folder).catch(() => null);
  if (root === null) {
    return;
  }
  const store = createFsStore(root);
  const current = (await readAiSkillsManifest(store))?.files ?? [];
  const names = skillNames(current);
  const dropped = previous.filter((file) => !current.includes(file));
  // the core removes the files it no longer ships, not the folders they leave empty
  await pruneEmptyFolders(root, AI_SKILLS_DIR, dropped);

  for (const dir of ['.claude', CLAUDE_SKILLS_DIR]) {
    const path = join(root, dir);
    if ((await statOf(path)) === null) {
      continue;
    }
    const real = await realpath(path).catch(() => null);
    if (real === null || !within(real, root)) {
      return;
    }
  }
  if (await sameTarget(join(root, CLAUDE_SKILLS_DIR), join(root, AI_SKILLS_DIR))) {
    return; // Claude Code already reads the folder of the skills
  }

  for (const name of skillNames(previous).filter((name) => !names.includes(name))) {
    const path = join(root, CLAUDE_SKILLS_DIR, name);
    const stats = await statOf(path);
    if (stats?.isSymbolicLink()) {
      await rm(path, { force: true });
    } else if (stats?.isDirectory()) {
      await removeCopies(root, store, dropped.filter((file) => file.startsWith(`${name}/`)));
    }
  }

  for (const name of names) {
    const path = join(root, CLAUDE_SKILLS_DIR, name);
    const source = join(root, AI_SKILLS_DIR, name);
    if (await sameTarget(path, source)) {
      continue; // already exposed: replacing it could delete the source
    }
    const stats = await statOf(path);
    if (platform !== 'win32') {
      await rm(path, { recursive: true, force: true }); // a link is removed, never followed
      await mkdir(dirname(path), { recursive: true });
      try {
        await link(`../../${AI_SKILLS_DIR}/${name}`, path);
        continue;
      } catch {
        // a file system without links: copy below
      }
    } else if (stats !== null && !stats.isDirectory()) {
      await rm(path, { force: true });
    }
    for (const file of current.filter((file) => file.startsWith(`${name}/`))) {
      await writeIfChanged(store, `${CLAUDE_SKILLS_DIR}/${file}`, await store.read(`${AI_SKILLS_DIR}/${file}`));
    }
    await removeCopies(root, store, dropped.filter((file) => file.startsWith(`${name}/`)));
  }
}

async function removeCopies(root: string, store: ProjectStore, files: readonly string[]): Promise<void> {
  for (const file of files) {
    await store.remove(`${CLAUDE_SKILLS_DIR}/${file}`);
  }
  await pruneEmptyFolders(root, CLAUDE_SKILLS_DIR, files);
}

/** Removes the folders under `base` that held `files` and are now empty. */
async function pruneEmptyFolders(root: string, base: string, files: readonly string[]): Promise<void> {
  for (const file of files) {
    for (let dir = dirname(file); dir !== '.'; dir = dirname(dir)) {
      const path = join(root, base, dir);
      const real = await realpath(path).catch(() => null);
      if (real !== null && within(real, root)) {
        await rmdir(path).catch(() => undefined); // not empty: it holds files of the author
      }
    }
  }
}

function skillNames(files: readonly string[]): string[] {
  return [...new Set(files.map((file) => file.split('/')[0]))];
}

async function statOf(path: string): Promise<Stats | null> {
  return lstat(path).catch(() => null);
}

/** True when both paths exist and resolve to the same place. */
async function sameTarget(path: string, other: string): Promise<boolean> {
  const [a, b] = await Promise.all([path, other].map((p) => realpath(p).catch(() => null)));
  return a !== null && a === b;
}
