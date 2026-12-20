import { randomBytes } from 'node:crypto';
import { mkdir, open, readFile, readdir, realpath, rename, stat, unlink } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import type { ProjectStore } from '@wyon/core';

/** Infix of the temporary files used for atomic writes; such files are never listed. */
const TEMP_MARK = '.wyon-tmp-';

function missing(error: unknown): boolean {
  const code = (error as NodeJS.ErrnoException).code;
  return code === 'ENOENT' || code === 'ENOTDIR';
}

/** Writes beside the target, flushes, then renames: readers see the old or the new file, never half of one. */
async function writeWhole(target: string, content: string | Uint8Array): Promise<void> {
  const temp = `${target}${TEMP_MARK}${randomBytes(6).toString('hex')}`;
  try {
    const handle = await open(temp, 'wx');
    try {
      await handle.writeFile(content);
      await handle.sync();
    } finally {
      await handle.close();
    }
    await rename(temp, target);
  } catch (error) {
    await unlink(temp).catch(() => undefined);
    throw error;
  }
}

/** True when `path` is `folder` or below it. The root of a disk already ends with a separator. */
export const within = (path: string, folder: string): boolean => path === folder || path.startsWith(folder.endsWith(sep) ? folder : folder + sep);

/**
 * Reads and writes a project folder on the disk. The only place where the core meets the file system.
 * Every path is checked: it must stay inside the project folder, symbolic links included.
 */
export function createFsStore(folder: string): ProjectStore {
  const root = resolve(folder);
  let realRoot: string | undefined;
  /** The writes to one file run one after the other: on Windows, two renames onto the same target fail with EPERM. */
  const writing = new Map<string, Promise<void>>();

  const lexical = (relative: string): string => {
    const full = resolve(root, relative);
    if (!within(full, root)) {
      throw new Error(`path leaves the project folder: ${relative}`);
    }
    return full;
  };

  /** Refuses a path whose existing part resolves, through a symbolic link, outside the project folder. */
  const inside = async (relative: string): Promise<string> => {
    const full = lexical(relative);
    try {
      realRoot ??= await realpath(root);
    } catch (error) {
      if (missing(error)) {
        return full; // the folder does not exist yet: nothing in it can be a link
      }
      throw error;
    }
    let probe = full;
    for (;;) {
      try {
        const real = await realpath(probe);
        if (!within(real, realRoot)) {
          throw new Error(`path leaves the project folder: ${relative}`);
        }
        return full;
      } catch (error) {
        if (!missing(error)) {
          throw error;
        }
        const parent = dirname(probe);
        if (parent === probe) {
          return full;
        }
        probe = parent;
      }
    }
  };

  /** Atomic write of text or bytes, serialised per target. */
  const writeAt = async (path: string, content: string | Uint8Array): Promise<void> => {
    lexical(path);
    await mkdir(root, { recursive: true }); // the first write may be the one that creates the folder
    const target = await inside(path);
    if (target === root) {
      throw new Error('cannot write to the project root');
    }
    await mkdir(dirname(target), { recursive: true });
    await inside(path); // re-check now that the folders exist (a link could have been created in between)
    const previous = writing.get(target) ?? Promise.resolve();
    const current = previous.then(() => writeWhole(target, content));
    const settled = current.catch(() => undefined);
    writing.set(target, settled);
    try {
      await current;
    } finally {
      if (writing.get(target) === settled) {
        writing.delete(target);
      }
    }
  };

  return {
    async list(dir) {
      const path = await inside(dir);
      try {
        const entries = await readdir(path, { withFileTypes: true });
        return entries
          .filter((e) => e.isFile() && !e.name.includes(TEMP_MARK))
          .map((e) => e.name)
          .sort();
      } catch (error) {
        if (missing(error)) {
          return [];
        }
        throw error;
      }
    },

    read: async (path) => readFile(await inside(path), 'utf8'),

    async exists(path) {
      try {
        return (await stat(await inside(path))).isFile();
      } catch (error) {
        if (missing(error)) {
          return false;
        }
        throw error;
      }
    },

    write: (path, content) => writeAt(path, content),

    writeBytes: (path, content) => writeAt(path, content),

    readBytes: async (path) => new Uint8Array(await readFile(await inside(path))),

    async modifiedAt(path) {
      try {
        return (await stat(await inside(path))).mtime.toISOString();
      } catch (error) {
        if (missing(error)) {
          return undefined;
        }
        throw error;
      }
    },

    async remove(path) {
      try {
        await unlink(await inside(path));
      } catch (error) {
        if (!missing(error)) {
          throw error;
        }
      }
    },
  };
}
