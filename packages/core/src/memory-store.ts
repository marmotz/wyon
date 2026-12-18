import { dirname, normalizeProjectPath } from './paths';
import type { ProjectStore } from './ports';

/** In-memory {@link ProjectStore} for tests and previews. Exposes what happened for assertions. */
export interface MemoryStore extends ProjectStore {
  /** Current files, by normalised path. */
  readonly files: Map<string, string>;
  /** Current binary files, by normalised path. A path lives in `files` or in `binaries`, never both. */
  readonly binaries: Map<string, Uint8Array>;
  /** Every path passed to `write` or `writeBytes`, in order. */
  readonly writes: string[];
  /** Every path passed to `remove` that existed, in order. */
  readonly removals: string[];
  /** Makes the next writes whose path matches fail (simulates a full disk or a crash). Null clears it. */
  failWritesWhen(predicate: ((path: string) => boolean) | null): void;
}

export function createMemoryStore(initial: Readonly<Record<string, string>> = {}): MemoryStore {
  const files = new Map<string, string>();
  for (const [path, content] of Object.entries(initial)) {
    files.set(normalizeProjectPath(path), content);
  }
  const binaries = new Map<string, Uint8Array>();
  const writes: string[] = [];
  const removals: string[] = [];
  /** When each file written through the store was last written (files given at the start have no time). */
  const modified = new Map<string, string>();
  let failing: ((path: string) => boolean) | null = null;
  return {
    files,
    binaries,
    writes,
    removals,
    failWritesWhen(predicate) {
      failing = predicate;
    },
    async list(dir) {
      const base = normalizeProjectPath(dir);
      return [...files.keys(), ...binaries.keys()]
        .filter((path) => dirname(path) === base)
        .map((path) => path.slice(base === '' ? 0 : base.length + 1))
        .sort();
    },
    async read(path) {
      const content = files.get(normalizeProjectPath(path));
      if (content === undefined) {
        throw new Error(`file not found: ${path}`);
      }
      return content;
    },
    async exists(path) {
      const normalized = normalizeProjectPath(path);
      return files.has(normalized) || binaries.has(normalized);
    },
    async write(path, content) {
      const normalized = normalizeProjectPath(path);
      if (normalized === '') {
        throw new Error('cannot write to the project root');
      }
      if (failing?.(normalized)) {
        throw new Error(`write failed: ${normalized}`);
      }
      binaries.delete(normalized);
      files.set(normalized, content);
      modified.set(normalized, new Date().toISOString());
      writes.push(normalized);
    },
    async readBytes(path) {
      const content = binaries.get(normalizeProjectPath(path));
      if (content === undefined) {
        throw new Error(`file not found: ${path}`);
      }
      return content.slice();
    },
    async writeBytes(path, content) {
      const normalized = normalizeProjectPath(path);
      if (normalized === '') {
        throw new Error('cannot write to the project root');
      }
      if (failing?.(normalized)) {
        throw new Error(`write failed: ${normalized}`);
      }
      files.delete(normalized);
      binaries.set(normalized, content.slice());
      modified.set(normalized, new Date().toISOString());
      writes.push(normalized);
    },
    async remove(path) {
      const normalized = normalizeProjectPath(path);
      if (files.delete(normalized) || binaries.delete(normalized)) {
        removals.push(normalized);
        modified.delete(normalized);
      }
    },
    async modifiedAt(path) {
      return modified.get(normalizeProjectPath(path));
    },
  };
}
