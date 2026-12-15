import { mergeFile, type Conflict } from './merge-file';
import type { SyncRemote } from './remote';

/** The project files on this computer. The shell implements it with `fs`; tests with a map. */
export interface LocalFiles {
  list(): Promise<string[]>;
  read(path: string): Promise<string | null>;
  /** null deletes the file. */
  write(path: string, content: string | null): Promise<void>;
}

export class MemoryLocal implements LocalFiles {
  readonly files = new Map<string, string>();
  constructor(initial: Record<string, string> = {}) {
    for (const [p, c] of Object.entries(initial)) this.files.set(p, c);
  }
  async list(): Promise<string[]> {
    return [...this.files.keys()].sort();
  }
  async read(path: string): Promise<string | null> {
    return this.files.get(path) ?? null;
  }
  async write(path: string, content: string | null): Promise<void> {
    if (content === null) this.files.delete(path);
    else this.files.set(path, content);
  }
}

export interface SyncState {
  cursor: number;
  /** Per file: the server revision last synced and its content then (the base of the next merge). */
  files: Record<string, { revision: number; base: string | null }>;
}

export interface OpenConflict {
  readonly path: string;
  readonly base: string | null;
  readonly mine: string | null;
  readonly theirs: string | null;
  readonly theirsRevision: number;
  readonly details: readonly Conflict[];
}

export interface SyncReport {
  /** Files taken from the server unchanged. */
  readonly pulled: number;
  /** Files merged automatically (both sides had changed). */
  readonly merged: number;
  readonly pushed: number;
  /** Pushes refused because the server had moved on (each one triggers a new pull). */
  readonly retries: number;
  readonly conflicts: readonly string[];
}

/** Local-only folders never leave the computer (T40). */
export function isSynced(path: string): boolean {
  return !/(^|\/)\.(versions|exports|sync)(\/|$)/.test(path) && !path.split('/').some((part) => part.startsWith('.') && part !== '.');
}

const MAX_ROUNDS = 8;

export class SyncClient {
  readonly state: SyncState;
  private readonly open = new Map<string, OpenConflict>();

  constructor(
    private readonly remote: SyncRemote,
    private readonly local: LocalFiles,
    state: SyncState = { cursor: 0, files: {} },
  ) {
    this.state = state;
  }

  conflicts(): readonly OpenConflict[] {
    return [...this.open.values()];
  }

  async sync(): Promise<SyncReport> {
    const counters = { pulled: 0, merged: 0, pushed: 0, retries: 0 };
    for (let round = 0; round < MAX_ROUNDS; round++) {
      await this.pull(counters);
      if (await this.push(counters)) {
        counters.retries++;
        continue;
      }
      break;
    }
    return { ...counters, conflicts: [...this.open.keys()].sort() };
  }

  /** The author's answer to a conflict: the content to keep (null deletes the file). */
  async resolve(path: string, content: string | null): Promise<void> {
    const conflict = this.open.get(path);
    if (!conflict) throw new Error(`no conflict on ${path}`);
    await this.local.write(path, content);
    this.state.files[path] = { revision: conflict.theirsRevision, base: conflict.theirs };
    this.open.delete(path);
  }

  private async pull(counters: { pulled: number; merged: number }): Promise<void> {
    const { cursor, files } = await this.remote.changesSince(this.state.cursor);
    for (const remote of files) {
      if (!isSynced(remote.path)) continue;
      const known = this.state.files[remote.path];
      if ((known?.revision ?? 0) === remote.revision) continue; // our own change coming back
      const mine = await this.local.read(remote.path);
      const base = known?.base ?? null;
      const theirs = remote.content;

      const pending = this.open.get(remote.path);
      if (pending) {
        this.open.set(remote.path, { ...pending, theirs, theirsRevision: remote.revision });
        continue;
      }
      if (mine === theirs) {
        this.state.files[remote.path] = { revision: remote.revision, base: theirs }; // converged (also after a lost reply)
      } else if (mine === base) {
        await this.local.write(remote.path, theirs);
        this.state.files[remote.path] = { revision: remote.revision, base: theirs };
        counters.pulled++;
      } else if (theirs === base) {
        this.state.files[remote.path] = { revision: remote.revision, base: theirs }; // only we changed it
      } else if (mine === null || theirs === null) {
        this.open.set(remote.path, { path: remote.path, base, mine, theirs, theirsRevision: remote.revision, details: [] });
      } else {
        const merge = mergeFile(remote.path, base ?? '', mine, theirs);
        if (merge.conflicts.length === 0) {
          await this.local.write(remote.path, merge.content);
          this.state.files[remote.path] = { revision: remote.revision, base: theirs };
          counters.merged++;
        } else {
          this.open.set(remote.path, { path: remote.path, base, mine, theirs, theirsRevision: remote.revision, details: merge.conflicts });
        }
      }
    }
    this.state.cursor = Math.max(this.state.cursor, cursor);
  }

  /** Returns true when the server refused a change: the caller pulls again. */
  private async push(counters: { pushed: number }): Promise<boolean> {
    const paths = new Set([...(await this.local.list()), ...Object.keys(this.state.files)]);
    let refused = false;
    for (const path of [...paths].sort()) {
      if (!isSynced(path) || this.open.has(path)) continue;
      const mine = await this.local.read(path);
      const known = this.state.files[path];
      if (mine === (known?.base ?? null)) continue;
      const result = await this.remote.put(path, mine, known?.revision ?? 0);
      if (result.ok) {
        this.state.files[path] = { revision: result.file.revision, base: mine };
        counters.pushed++;
      } else {
        refused = true;
      }
    }
    return refused;
  }
}
