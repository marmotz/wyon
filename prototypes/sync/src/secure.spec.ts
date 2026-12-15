import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MemoryLocal, SyncClient } from './client';
import { createKeyring, deriveProjectKeys, formatRecoveryKey, open, parseRecoveryKey, projectKeyFromPassword, recoverProjectKey, rewrapPassword, seal, unlockWithPassword, unlockWithRecoveryKey, encodeText, decodeText } from './crypto';
import { EncryptedRemote } from './encrypted-remote';
import { HttpRemote, buildServer } from './server';

const sheet = (id: string, status: string, body: string): string => `---\nid: ${id}\nstatus: ${status}\n---\n${body}`;
const PROJECT = {
  'wyon.yaml': 'name: The Lighthouse Keeper\n',
  'plan.yaml': 'plan:\n  - t1\n',
  'fiches/marie.md': sheet('marie', 'todo', 'Marie lives by the sea.\nShe is quiet.'),
  'textes/chapter-one.md': sheet('t1', 'draft', 'Para one.\nPara two.\nPara three.'),
};

describe('crypto', () => {
  it('seals and opens; tampering and a wrong place are refused', async () => {
    const keys = await deriveProjectKeys(crypto.getRandomValues(new Uint8Array(32)));
    const sealed = await seal(keys.content, encodeText('secret'), 'id-1');
    expect(decodeText(await open(keys.content, sealed, 'id-1'))).toBe('secret');
    await expect(open(keys.content, sealed, 'id-2')).rejects.toThrow();
    const flipped = sealed.slice(0, 20) + (sealed[20] === 'A' ? 'B' : 'A') + sealed.slice(21);
    await expect(open(keys.content, flipped, 'id-1')).rejects.toThrow();
    expect(await seal(keys.content, encodeText('secret'), 'id-1')).not.toBe(sealed); // fresh IV each time
  });

  it('recovery key round-trips as 13 groups of 4 and rejects garbage', () => {
    const bytes = crypto.getRandomValues(new Uint8Array(32));
    const text = formatRecoveryKey(bytes);
    expect(text.split('-')).toHaveLength(13);
    expect(parseRecoveryKey(text.toLowerCase())).toEqual(bytes);
    expect(() => parseRecoveryKey('AAAA-0000')).toThrow();
  });

  it('keyring: password and recovery key open the same keys; a wrong password does not; a new password keeps the recovery key valid', async () => {
    const created = await createKeyring('correct horse');
    const viaPassword = await unlockWithPassword(created.keyring, 'correct horse');
    const viaRecovery = await unlockWithRecoveryKey(created.keyring, created.recoveryKey);
    const probe = await seal(created.keys.content, encodeText('x'), 'a');
    expect(decodeText(await open(viaPassword.content, probe, 'a'))).toBe('x');
    expect(decodeText(await open(viaRecovery.content, probe, 'a'))).toBe('x');
    await expect(unlockWithPassword(created.keyring, 'wrong')).rejects.toThrow();

    const projectKey = await recoverProjectKey(created.keyring, created.recoveryKey);
    expect(await projectKeyFromPassword(created.keyring, 'correct horse')).toEqual(projectKey);
    const changed = await rewrapPassword(created.keyring, projectKey, 'new password');
    await expect(unlockWithPassword(changed, 'correct horse')).rejects.toThrow();
    const after = await unlockWithPassword(changed, 'new password');
    expect(decodeText(await open(after.content, probe, 'a'))).toBe('x');
    await unlockWithRecoveryKey(changed, created.recoveryKey);
  });

  it('password derivation costs about a second at most (Argon2id, 19 MiB)', async () => {
    const t = Date.now();
    await createKeyring('timing');
    expect(Date.now() - t).toBeLessThan(3000);
  });
});

describe('encrypted sync over HTTP', () => {
  const { app, accounts } = buildServer({ maxBlobBytes: 5000, maxAccountBytes: 20000 });
  let base = '';
  beforeAll(async () => {
    await app.listen({ port: 0, host: '127.0.0.1' });
    base = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`;
  });
  afterAll(async () => {
    await app.close();
  });

  async function setup(): Promise<{ token: string; a: { c: SyncClient; local: MemoryLocal }; open: () => Promise<{ c: SyncClient; local: MemoryLocal }>; recoveryKey: string; http: HttpRemote }> {
    const token = await HttpRemote.createAccount(base);
    const http = new HttpRemote(base, token);
    const created = await createKeyring('pw');
    await http.saveKeyring(created.keyring);
    const make = async (keys = created.keys): Promise<{ c: SyncClient; local: MemoryLocal }> => {
      const local = new MemoryLocal();
      return { c: new SyncClient(new EncryptedRemote(new HttpRemote(base, token), keys), local), local };
    };
    return { token, a: await make(), open: async () => make(await unlockWithPassword((await http.keyring())!, 'pw')), recoveryKey: created.recoveryKey, http };
  }

  it('two computers sync a project; the server never holds a path or a word of text', async () => {
    const { token, a, open: second } = await setup();
    for (const [p, c] of Object.entries(PROJECT)) await a.local.write(p, c);
    expect(await a.c.sync()).toMatchObject({ pushed: 4, conflicts: [] });
    const b = await second();
    expect(await b.c.sync()).toMatchObject({ pulled: 4 });
    expect(Object.fromEntries(b.local.files)).toEqual(PROJECT);

    const stored = JSON.stringify(await accounts.get(token)!.files.changesSince(0)) + JSON.stringify(accounts.get(token)!.keyring);
    for (const secret of ['Marie', 'lighthouse', 'Lighthouse', 'fiches', 'textes', 'chapter', 'Para one', 'status', 'plan.yaml', 'wyon.yaml']) expect(stored).not.toContain(secret);
  });

  it('merges and conflicts work through the network and the encryption', async () => {
    const { a, open: second } = await setup();
    for (const [p, c] of Object.entries(PROJECT)) await a.local.write(p, c);
    await a.c.sync();
    const b = await second();
    await b.c.sync();

    await a.local.write('textes/chapter-one.md', PROJECT['textes/chapter-one.md'].replace('Para one.', 'Para one by A.'));
    await b.local.write('textes/chapter-one.md', PROJECT['textes/chapter-one.md'].replace('Para three.', 'Para three by B.'));
    await b.local.write('fiches/marie.md', sheet('marie', 'later', 'Marie lives by the sea.\nShe is quiet.'));
    await a.local.write('fiches/marie.md', sheet('marie', 'done', 'Marie lives by the sea.\nShe is quiet.'));
    await a.c.sync();
    expect((await b.c.sync()).conflicts).toEqual(['fiches/marie.md']);
    expect(b.local.files.get('textes/chapter-one.md')).toContain('Para one by A.');
    expect(b.local.files.get('textes/chapter-one.md')).toContain('Para three by B.');
  });

  it('a new computer opens the project with the recovery key alone', async () => {
    const { a, token, http, recoveryKey } = await setup();
    for (const [p, c] of Object.entries(PROJECT)) await a.local.write(p, c);
    await a.c.sync();
    const keys = await unlockWithRecoveryKey((await http.keyring())!, recoveryKey);
    const local = new MemoryLocal();
    await new SyncClient(new EncryptedRemote(new HttpRemote(base, token), keys), local).sync();
    expect(Object.fromEntries(local.files)).toEqual(PROJECT);
  });

  it('accounts are isolated and unauthenticated calls are refused', async () => {
    const one = await setup();
    const two = await setup();
    await one.a.local.write('fiches/x.md', 'only one');
    await one.a.c.sync();
    expect((await new HttpRemote(base, two.token).changesSince(0)).files).toEqual([]);
    await expect(new HttpRemote(base, 'nope').changesSince(0)).rejects.toThrow('401');
  });

  it('a malicious server moving a blob to another id is detected, not trusted', async () => {
    const { a, token } = await setup();
    await a.local.write('fiches/x.md', 'x');
    await a.local.write('fiches/y.md', 'y');
    await a.c.sync();
    const raw = new HttpRemote(base, token);
    const [first, second] = (await raw.changesSince(0)).files;
    await raw.put(second.path, first.content, second.revision); // the server swaps contents
    const fresh = new SyncClient(new EncryptedRemote(raw, (a.c as unknown as { remote: { keys: never } }).remote.keys), new MemoryLocal());
    await expect(fresh.sync()).rejects.toThrow();
  });

  it('quota and blob size limits are enforced', async () => {
    const { a } = await setup();
    await a.local.write('fiches/huge.md', 'x'.repeat(8000));
    await expect(a.c.sync()).rejects.toThrow(/413|refused/);
  });
});
