/**
 * What the core needs from the outside world. The core never touches the disk itself:
 * the shell implements this with `fs`, a test implements it in memory.
 * Paths are relative to the project folder and use `/`. An implementation must refuse any
 * path that leaves the project folder (absolute path, `..` segment).
 */
export interface ProjectStore {
  /** Names of the files directly inside `dir`, sorted. A missing folder gives an empty list. `''` is the root. */
  list(dir: string): Promise<string[]>;
  /** Content of a file. Rejects when the file does not exist. */
  read(path: string): Promise<string>;
  /** True when `path` is an existing file. */
  exists(path: string): Promise<boolean>;
  /**
   * Replaces the whole content of a file, creating missing folders. Atomic: a reader (or a crash)
   * sees either the old content or the new one, never a mix.
   */
  write(path: string, content: string): Promise<void>;
  /** Content of a binary file. Rejects when the file does not exist. */
  readBytes(path: string): Promise<Uint8Array>;
  /** Same guarantees as `write` (atomic, creates missing folders), for binary content. */
  writeBytes(path: string, content: Uint8Array): Promise<void>;
  /** Deletes a file. Removing a file that does not exist is not an error. */
  remove(path: string): Promise<void>;
  /** When the file was last modified (ISO 8601), or undefined when unknown or missing. Optional: not every store keeps it. */
  modifiedAt?(path: string): Promise<string | undefined>;
}
