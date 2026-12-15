import Fastify, { type FastifyInstance } from 'fastify';
import type { Keyring } from './crypto';
import { MemoryRemote, type PutResult, type RemoteFile, type SyncRemote } from './remote';

interface Account {
  readonly files: MemoryRemote;
  keyring: Keyring | null;
  bytes: number;
}

export interface ServerOptions {
  readonly maxBlobBytes?: number;
  readonly maxAccountBytes?: number;
}

/**
 * Prototype of the WYON sync service: stores sealed blobs under opaque ids, with revisions and a keyring.
 * It holds no key and never parses a blob. Accounts are a bearer token each: real accounts, billing, storage
 * and backups are not prototyped.
 */
export function buildServer(options: ServerOptions = {}): { app: FastifyInstance; accounts: Map<string, Account> } {
  const maxBlob = options.maxBlobBytes ?? 1_000_000;
  const maxAccount = options.maxAccountBytes ?? 50_000_000;
  const accounts = new Map<string, Account>();
  const app = Fastify({ bodyLimit: maxBlob + 4096 });

  app.post('/accounts', async () => {
    const token = toToken();
    accounts.set(token, { files: new MemoryRemote(), keyring: null, bytes: 0 });
    return { token };
  });

  app.decorateRequest('account', null);
  app.addHook('preHandler', async (req, reply) => {
    if (req.routeOptions.url === '/accounts') return;
    const token = /^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1];
    const account = token ? accounts.get(token) : undefined;
    if (!account) return reply.code(401).send({ error: 'unauthorized' });
    (req as unknown as { account: Account }).account = account;
  });
  const of = (req: unknown): Account => (req as { account: Account }).account;

  app.get('/keyring', async (req, reply) => (of(req).keyring ? of(req).keyring : reply.code(404).send({ error: 'none' })));
  app.put('/keyring', async (req) => {
    of(req).keyring = req.body as Keyring;
    return { ok: true };
  });

  app.get('/changes', async (req) => of(req).files.changesSince(Number((req.query as { cursor?: string }).cursor ?? 0)));

  app.put('/files/:id', async (req, reply) => {
    const { id } = req.params as { id: string };
    const { data, expectedRevision } = req.body as { data: string; expectedRevision: number };
    const account = of(req);
    if (typeof data !== 'string' || data.length > maxBlob) return reply.code(413).send({ error: 'blob too large' });
    const previous = account.files.snapshot()[id]?.length ?? 0;
    if (account.bytes - previous + data.length > maxAccount) return reply.code(507).send({ error: 'quota exceeded' });
    const result = await account.files.put(id, data, expectedRevision);
    if (!result.ok) return reply.code(409).send(result);
    account.bytes += data.length - previous;
    return result;
  });

  return { app, accounts };
}

function toToken(): string {
  return Array.from(globalThis.crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Client of the prototype service: same contract as the in-memory remote, over HTTP. */
export class HttpRemote implements SyncRemote {
  constructor(
    private readonly base: string,
    private readonly token: string,
  ) {}

  static async createAccount(base: string): Promise<string> {
    return ((await (await fetch(`${base}/accounts`, { method: 'POST' })).json()) as { token: string }).token;
  }

  private headers(): Record<string, string> {
    return { authorization: `Bearer ${this.token}`, 'content-type': 'application/json' };
  }

  async keyring(): Promise<Keyring | null> {
    const res = await fetch(`${this.base}/keyring`, { headers: this.headers() });
    return res.status === 404 ? null : ((await res.json()) as Keyring);
  }

  async saveKeyring(keyring: Keyring): Promise<void> {
    const res = await fetch(`${this.base}/keyring`, { method: 'PUT', headers: this.headers(), body: JSON.stringify(keyring) });
    if (!res.ok) throw new Error(`keyring refused (${res.status})`);
  }

  async changesSince(cursor: number): Promise<{ cursor: number; files: RemoteFile[] }> {
    const res = await fetch(`${this.base}/changes?cursor=${cursor}`, { headers: this.headers() });
    if (!res.ok) throw new Error(`changes refused (${res.status})`);
    return (await res.json()) as { cursor: number; files: RemoteFile[] };
  }

  async put(path: string, content: string | null, expectedRevision: number): Promise<PutResult> {
    const res = await fetch(`${this.base}/files/${encodeURIComponent(path)}`, {
      method: 'PUT',
      headers: this.headers(),
      body: JSON.stringify({ data: content, expectedRevision }),
    });
    if (res.status === 409 || res.ok) return (await res.json()) as PutResult;
    throw new Error(`put refused (${res.status})`);
  }
}
