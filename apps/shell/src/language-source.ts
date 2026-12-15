import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { LanguagePackSource } from '@wyon/core';

/**
 * Language packs read from a `languages/` folder (T31). The build copies the repository's `languages/` into the
 * application, next to the main script; adding a language is adding a folder there.
 */
export function createLanguagePackSource(dir: string): LanguagePackSource {
  return {
    async folders() {
      try {
        return (await readdir(dir, { withFileTypes: true })).filter((e) => e.isDirectory()).map((e) => e.name);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
        throw error;
      }
    },
    async readFile(folder, file) {
      // folder and file come from the listing above and from fixed names; refuse anything that climbs out all the same
      if (folder.includes('/') || folder.includes('\\') || folder === '..' || file.includes('/') || file.includes('\\')) return null;
      try {
        return await readFile(join(dir, folder, file), 'utf8');
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
        throw error;
      }
    },
  };
}
