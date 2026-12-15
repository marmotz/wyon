import { dirname, normalizeProjectPath } from './paths';
import type { ProjectStore } from './ports';

/** In-memory {@link ProjectStore} for tests and previews. Exposes what happened for assertions. */
export interface MemoryStore extends ProjectStore {
  /** Current files, by normalised path. */
  readonly files: Map<string, string>;
  /** Every path passed to `write`, in order. */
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
  const writes: string[] = [];
  const removals: string[] = [];
  let failing: ((path: string) => boolean) | null = null;
  return {
    files,
    writes,
    removals,
    failWritesWhen(predicate) {
      failing = predicate;
    },
    async list(dir) {
      const base = normalizeProjectPath(dir);
      return [...files.keys()]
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
      return files.has(normalizeProjectPath(path));
    },
    async write(path, content) {
      const normalized = normalizeProjectPath(path);
      if (normalized === '') {
        throw new Error('cannot write to the project root');
      }
      if (failing?.(normalized)) {
        throw new Error(`write failed: ${normalized}`);
      }
      files.set(normalized, content);
      writes.push(normalized);
    },
    async remove(path) {
      const normalized = normalizeProjectPath(path);
      if (files.delete(normalized)) {
        removals.push(normalized);
      }
    },
  };
}
