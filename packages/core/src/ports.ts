/**
 * What the core needs from the outside world. The core never touches the disk itself:
 * the shell implements this with `fs`, a test implements it in memory.
 * Paths are relative to the project folder and use `/`.
 */
export interface ProjectStore {
  /** Names of the files directly inside `dir`, sorted. A missing folder gives an empty list. */
  list(dir: string): Promise<string[]>;
  read(path: string): Promise<string>;
}
