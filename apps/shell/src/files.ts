import { randomBytes } from 'node:crypto';
import { readFile, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

/** Files the author picks through a dialog: outside the project folder, so not a `ProjectStore`. */
export interface FileAccess {
  /** Content of the file. Refuses a file larger than `maxBytes`. */
  readFile(path: string, maxBytes: number): Promise<Uint8Array>;
  /** Replaces the file: the old content stays until the new one is complete. */
  writeFile(path: string, data: string | Uint8Array): Promise<void>;
}

export const diskFiles: FileAccess = {
  async readFile(path, maxBytes) {
    const info = await stat(path);
    if (!info.isFile()) {
      throw new Error(`not a file: ${path}`);
    }
    if (info.size > maxBytes) {
      throw new Error(`file too large (${info.size} bytes, limit ${maxBytes})`);
    }
    return new Uint8Array(await readFile(path));
  },

  async writeFile(path, data) {
    const temp = join(dirname(path), `.wyon-export-${randomBytes(6).toString('hex')}.tmp`);
    try {
      await writeFile(temp, data);
      await rename(temp, path);
    } catch (error) {
      await unlink(temp).catch(() => undefined);
      throw error;
    }
  },
};

/**
 * Whether the folder exists and is a directory, following symbolic links.
 * Only "not found" answers (`ENOENT`, `ENOTDIR`) mean false: on any other error (permissions, unreadable volume)
 * the folder is assumed to be there, so nothing is ever forgotten on a doubt.
 */
export async function directoryExists(folder: string): Promise<boolean> {
  try {
    return (await stat(folder)).isDirectory();
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    return !(code === 'ENOENT' || code === 'ENOTDIR');
  }
}
