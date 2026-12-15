/** One file as the server knows it. `content` is null for a deleted file (tombstone). */
export interface RemoteFile {
  readonly path: string;
  /** Server-wide sequence number of the last accepted change to this file. */
  readonly revision: number;
  readonly content: string | null;
}

export type PutResult =
  | { readonly ok: true; readonly file: RemoteFile }
  /** Someone changed the file since `expectedRevision`: pull, merge, try again. */
  | { readonly ok: false; readonly current: RemoteFile | null };

/**
 * What the client needs from a server (T41). The real server, when it exists, implements this; the
 * prototype uses {@link MemoryRemote}. Accounts, projects and encryption are layers around this contract.
 */
export interface SyncRemote {
  /** Latest state of every file changed after `cursor`, and the new cursor. */
  changesSince(cursor: number): Promise<{ readonly cursor: number; readonly files: readonly RemoteFile[] }>;
  /** Compare-and-swap: accepted only if the file is still at `expectedRevision` (0 for a new file). */
  put(path: string, content: string | null, expectedRevision: number): Promise<PutResult>;
}

/** In-memory server with the same contract, plus failure injection for tests. */
export class MemoryRemote implements SyncRemote {
  private readonly files = new Map<string, RemoteFile>();
  private seq = 0;
  /** Number of upcoming `put` calls whose reply is lost after the server accepted them. */
  loseNextReplies = 0;
  /** Number of upcoming calls that fail before reaching the server. */
  failNextCalls = 0;
  readonly log: { path: string; accepted: boolean }[] = [];

  async changesSince(cursor: number): Promise<{ cursor: number; files: RemoteFile[] }> {
    if (this.failNextCalls > 0) {
      this.failNextCalls--;
      throw new Error('network down');
    }
    return { cursor: this.seq, files: [...this.files.values()].filter((f) => f.revision > cursor).sort((a, b) => a.path.localeCompare(b.path)) };
  }

  async put(path: string, content: string | null, expectedRevision: number): Promise<PutResult> {
    if (this.failNextCalls > 0) {
      this.failNextCalls--;
      throw new Error('network down');
    }
    const current = this.files.get(path) ?? null;
    if ((current?.revision ?? 0) !== expectedRevision) {
      // The same content already stored is a success: a retry after a lost reply lands here.
      if (current && current.content === content) {
        this.log.push({ path, accepted: true });
        return { ok: true, file: current };
      }
      this.log.push({ path, accepted: false });
      return { ok: false, current };
    }
    const file: RemoteFile = { path, revision: ++this.seq, content };
    this.files.set(path, file);
    this.log.push({ path, accepted: true });
    if (this.loseNextReplies > 0) {
      this.loseNextReplies--;
      throw new Error('reply lost');
    }
    return { ok: true, file };
  }

  /** Test helper: what the server holds right now. */
  snapshot(): Record<string, string> {
    const out: Record<string, string> = {};
    for (const f of this.files.values()) if (f.content !== null) out[f.path] = f.content;
    return out;
  }
}
