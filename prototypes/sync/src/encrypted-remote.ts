import { decodeText, encodeText, open, opaqueId, seal, type ProjectKeys } from './crypto';
import type { PutResult, RemoteFile, SyncRemote } from './remote';

interface Payload {
  readonly path: string;
  readonly content: string | null;
}

/**
 * Puts the sync contract (T41) through encryption (T44): the inner remote only sees opaque ids and sealed blobs;
 * paths, contents and deletions are inside the sealed payload. A blob moved to another id fails to open.
 */
export class EncryptedRemote implements SyncRemote {
  constructor(
    private readonly inner: SyncRemote,
    private readonly keys: ProjectKeys,
  ) {}

  private async decrypt(file: RemoteFile): Promise<RemoteFile> {
    const payload = JSON.parse(decodeText(await open(this.keys.content, file.content!, file.path))) as Payload;
    if ((await opaqueId(this.keys, payload.path)) !== file.path) throw new Error('blob does not belong to this id');
    return { path: payload.path, revision: file.revision, content: payload.content };
  }

  async changesSince(cursor: number): Promise<{ cursor: number; files: RemoteFile[] }> {
    const result = await this.inner.changesSince(cursor);
    return { cursor: result.cursor, files: await Promise.all(result.files.map((f) => this.decrypt(f))) };
  }

  async put(path: string, content: string | null, expectedRevision: number): Promise<PutResult> {
    const id = await opaqueId(this.keys, path);
    const sealed = await seal(this.keys.content, encodeText(JSON.stringify({ path, content } satisfies Payload)), id);
    const result = await this.inner.put(id, sealed, expectedRevision);
    if (result.ok) return { ok: true, file: { path, revision: result.file.revision, content } };
    return { ok: false, current: result.current ? await this.decrypt(result.current) : null };
  }
}
