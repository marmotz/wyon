import { withAiGuide } from '@wyon/core';
import { lstat, readFile, realpath, symlink } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { createFsStore, within } from './fs-store';

/** Instructions read by most AI agents. */
const AGENTS = 'AGENTS.md';
/** Instructions read by Claude Code. */
const CLAUDE = 'CLAUDE.md';

export interface AgentGuideOptions {
  readonly platform?: NodeJS.Platform;
  /** Creates a symbolic link (replaced in tests). */
  readonly link?: (target: string, path: string) => Promise<void>;
}

/**
 * Keeps the WYON block of `AGENTS.md` up to date and makes Claude Code read it: `CLAUDE.md` is a relative link to it,
 * or a copy where links are not available. A `CLAUDE.md` of the author gets the block too.
 */
export async function exposeAiGuide(
  folder: string,
  appVersion: string,
  { platform = process.platform, link = (target, path) => symlink(target, path, 'file') }: AgentGuideOptions = {},
): Promise<void> {
  const root = await realpath(folder).catch(() => null);
  if (root === null) {
    return;
  }
  const store = createFsStore(root);

  /** The file behind `name`, relative to the project; null when it is a broken link or leads outside. */
  const resolveFile = async (name: string): Promise<string | null> => {
    const path = join(root, name);
    if ((await lstat(path).catch(() => null)) === null) {
      return name;
    }
    const real = await realpath(path).catch(() => null);
    return real !== null && within(real, root) ? relative(root, real).split(sep).join('/') : null;
  };
  const update = async (path: string, content: string): Promise<void> => {
    const next = withAiGuide(content, appVersion);
    if (next !== null) {
      await store.write(path, next);
    }
  };

  const agents = await resolveFile(AGENTS);
  if (agents === null) {
    return;
  }
  await update(agents, (await store.exists(agents)) ? await store.read(agents) : '');

  const stats = await lstat(join(root, CLAUDE)).catch(() => null);
  if (stats?.isSymbolicLink()) {
    return; // already linked to AGENTS.md, or a link the author chose
  }
  if (stats !== null) {
    const content = await readFile(join(root, CLAUDE), 'utf8');
    // a link turned into a plain file by a synchronisation tool holds only its target
    if (content.trim() !== AGENTS) {
      // importing AGENTS.md already brings the block in
      if (!/^@(\.\/)?AGENTS\.md\s*$/m.test(content)) {
        await update(CLAUDE, content);
      }
      return;
    }
  } else if (platform !== 'win32') {
    try {
      await link(AGENTS, join(root, CLAUDE));
      return;
    } catch {
      // a file system without links: copy below
    }
  }
  await store.write(CLAUDE, await readFile(join(root, agents), 'utf8'));
}
