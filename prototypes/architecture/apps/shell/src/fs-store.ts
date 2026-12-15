import { readFile, readdir } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import type { ProjectStore } from '@wyon/core';

/** Reads a project folder from the disk. The only place where the core meets the file system. */
export function createFsStore(folder: string): ProjectStore {
  const root = resolve(folder);
  const inside = (relative: string): string => {
    const full = resolve(root, relative);
    if (full !== root && !full.startsWith(root + sep)) {
      throw new Error(`path leaves the project folder: ${relative}`);
    }
    return full;
  };
  return {
    async list(dir) {
      try {
        const entries = await readdir(inside(dir), { withFileTypes: true });
        return entries.filter((e) => e.isFile()).map((e) => e.name).sort();
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
          return [];
        }
        throw error;
      }
    },
    read: async (path) => readFile(inside(path), 'utf8'),
  };
}
