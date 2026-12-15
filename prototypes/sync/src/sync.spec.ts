import { describe, expect, it } from 'vitest';
import { MemoryLocal, SyncClient, isSynced } from './client';
import { MemoryRemote } from './remote';

const sheet = (id: string, status: string, body: string, links = ''): string =>
  `---\nid: ${id}\nstatus: ${status}\n${links}---\n${body}`;

const PROJECT = {
  'wyon.yaml': 'name: Demo\n',
  'plan.yaml': 'plan:\n  - t1\n  - t2\n',
  'fiches/a.md': sheet('a', 'todo', 'Marie lives by the sea.\nShe is quiet.'),
  'textes/t1.md': sheet('t1', 'draft', 'Para one.\nPara two.\nPara three.'),
};

async function client(remote: MemoryRemote, files: Record<string, string> = {}): Promise<{ c: SyncClient; local: MemoryLocal }> {
  const local = new MemoryLocal(files);
  return { c: new SyncClient(remote, local), local };
}

describe('sync client', () => {
  it('first push then a second computer pulls everything', async () => {
    const remote = new MemoryRemote();
    const a = await client(remote, PROJECT);
    expect(await a.c.sync()).toMatchObject({ pushed: 4, conflicts: [] });
    const b = await client(remote);
    expect(await b.c.sync()).toMatchObject({ pulled: 4, pushed: 0 });
    expect(Object.fromEntries(b.local.files)).toEqual(PROJECT);
  });

  it('does nothing when nothing changed (no rewrite, no traffic)', async () => {
    const remote = new MemoryRemote();
    const a = await client(remote, PROJECT);
    await a.c.sync();
    const before = remote.log.length;
    expect(await a.c.sync()).toMatchObject({ pulled: 0, merged: 0, pushed: 0, retries: 0 });
    expect(remote.log.length).toBe(before);
  });

  it('merges edits made offline to the same file at different places', async () => {
    const remote = new MemoryRemote();
    const a = await client(remote, PROJECT);
    await a.c.sync();
    const b = await client(remote);
    await b.c.sync();

    await a.local.write('textes/t1.md', PROJECT['textes/t1.md'].replace('Para one.', 'Para one, edited by A.'));
    await b.local.write('textes/t1.md', PROJECT['textes/t1.md'].replace('Para three.', 'Para three, edited by B.'));
    await a.c.sync();
    const report = await b.c.sync();
    expect(report).toMatchObject({ merged: 1, conflicts: [] });
    await a.c.sync();
    const expected = PROJECT['textes/t1.md'].replace('Para one.', 'Para one, edited by A.').replace('Para three.', 'Para three, edited by B.');
    expect(b.local.files.get('textes/t1.md')).toBe(expected);
    expect(a.local.files.get('textes/t1.md')).toBe(expected);
  });

  it('keeps a real conflict open, loses nothing, and resolves it', async () => {
    const remote = new MemoryRemote();
    const a = await client(remote, PROJECT);
    await a.c.sync();
    const b = await client(remote);
    await b.c.sync();

    await a.local.write('fiches/a.md', sheet('a', 'done', 'Marie lives by the sea.\nShe is quiet.'));
    await b.local.write('fiches/a.md', sheet('a', 'later', 'Marie lives by the sea.\nShe is quiet.'));
    await a.c.sync();
    const report = await b.c.sync();
    expect(report.conflicts).toEqual(['fiches/a.md']);
    const [conflict] = b.c.conflicts();
    expect(conflict.mine).toContain('status: later');
    expect(conflict.theirs).toContain('status: done');
    expect(conflict.details[0]).toMatchObject({ kind: 'data', path: 'status' });
    expect(b.local.files.get('fiches/a.md')).toContain('status: later'); // local file untouched while open
    expect(remote.snapshot()['fiches/a.md']).toContain('status: done'); // server untouched too

    await b.c.resolve('fiches/a.md', sheet('a', 'done', 'Marie lives by the sea.\nShe is quiet.'));
    expect(b.c.conflicts()).toEqual([]);
    expect(await b.c.sync()).toMatchObject({ conflicts: [] });
  });

  it('a conflict stays open and tracks newer remote versions until resolved', async () => {
    const remote = new MemoryRemote();
    const a = await client(remote, PROJECT);
    await a.c.sync();
    const b = await client(remote);
    await b.c.sync();
    await a.local.write('fiches/a.md', sheet('a', 'done', 'Marie lives by the sea.\nShe is quiet.'));
    await b.local.write('fiches/a.md', sheet('a', 'later', 'Marie lives by the sea.\nShe is quiet.'));
    await a.c.sync();
    await b.c.sync();
    await a.local.write('fiches/a.md', sheet('a', 'final', 'Marie lives by the sea.\nShe is quiet.'));
    await a.c.sync();
    await b.c.sync();
    expect(b.c.conflicts()[0].theirs).toContain('status: final');
    await b.c.resolve('fiches/a.md', b.c.conflicts()[0].theirs);
    await b.c.sync();
    expect(b.local.files.get('fiches/a.md')).toContain('status: final');
  });

  it('deletion against untouched propagates; deletion against edit is a conflict', async () => {
    const remote = new MemoryRemote();
    const a = await client(remote, PROJECT);
    await a.c.sync();
    const b = await client(remote);
    await b.c.sync();

    await a.local.write('fiches/a.md', null);
    await a.c.sync();
    await b.c.sync();
    expect(b.local.files.has('fiches/a.md')).toBe(false);

    await a.local.write('textes/t1.md', null);
    await b.local.write('textes/t1.md', PROJECT['textes/t1.md'] + '\nNew paragraph.');
    await a.c.sync();
    expect((await b.c.sync()).conflicts).toEqual(['textes/t1.md']);
    expect(b.local.files.get('textes/t1.md')).toContain('New paragraph.'); // the edit is kept
  });

  it('two files created with the same name merge as an empty-base merge, without silent loss', async () => {
    const remote = new MemoryRemote();
    const a = await client(remote);
    const b = await client(remote);
    await a.local.write('fiches/new.md', sheet('n', 'todo', 'From A.'));
    await b.local.write('fiches/new.md', sheet('n', 'todo', 'From B.'));
    await a.c.sync();
    const report = await b.c.sync();
    const merged = b.local.files.get('fiches/new.md')!;
    expect(report.conflicts.length + (merged.includes('From A.') && merged.includes('From B.') ? 1 : 0)).toBeGreaterThan(0);
    expect(merged).toContain('From B.');
  });

  it('a lost reply after the server accepted a push does not duplicate or conflict', async () => {
    const remote = new MemoryRemote();
    const a = await client(remote, PROJECT);
    remote.loseNextReplies = 1;
    await expect(a.c.sync()).rejects.toThrow('reply lost');
    expect(await a.c.sync()).toMatchObject({ conflicts: [] });
    const b = await client(remote);
    await b.c.sync();
    expect(Object.fromEntries(b.local.files)).toEqual(PROJECT);
    expect(remote.snapshot()).toEqual(PROJECT);
  });

  it('a network failure leaves local files intact and the next sync completes', async () => {
    const remote = new MemoryRemote();
    const a = await client(remote, PROJECT);
    await a.c.sync();
    await a.local.write('plan.yaml', 'plan:\n  - t1\n  - t2\n  - t3\n');
    remote.failNextCalls = 1;
    await expect(a.c.sync()).rejects.toThrow('network down');
    expect(a.local.files.get('plan.yaml')).toContain('t3');
    await a.c.sync();
    expect(remote.snapshot()['plan.yaml']).toContain('t3');
  });

  it('never sends local-only folders', async () => {
    expect(isSynced('.versions/t1/2026.md')).toBe(false);
    expect(isSynced('.exports/x.docx')).toBe(false);
    expect(isSynced('fiches/a.md')).toBe(true);
    const remote = new MemoryRemote();
    const a = await client(remote, { ...PROJECT, '.versions/t1/v1.md': 'old', '.exports/e.docx': 'bin' });
    await a.c.sync();
    expect(Object.keys(remote.snapshot()).some((p) => p.startsWith('.'))).toBe(false);
  });

  it('persisted state lets a client resume after restart', async () => {
    const remote = new MemoryRemote();
    const a = await client(remote, PROJECT);
    await a.c.sync();
    const restarted = new SyncClient(remote, a.local, structuredClone(a.c.state));
    expect(await restarted.sync()).toMatchObject({ pulled: 0, merged: 0, pushed: 0 });
  });

  it('links added on both sides to different sheets converge through the consistency check input', async () => {
    const remote = new MemoryRemote();
    const base = {
      'fiches/a.md': sheet('a', 'todo', 'A.', 'links:\n  - to: b\n'),
      'fiches/b.md': sheet('b', 'todo', 'B.', 'links:\n  - to: a\n'),
      'fiches/c.md': sheet('c', 'todo', 'C.'),
    };
    const x = await client(remote, base);
    await x.c.sync();
    const y = await client(remote);
    await y.c.sync();
    // X links a to c on both sheets; Y links b to c on both sheets.
    await x.local.write('fiches/a.md', sheet('a', 'todo', 'A.', 'links:\n  - to: b\n  - to: c\n'));
    await x.local.write('fiches/c.md', sheet('c', 'todo', 'C.', 'links:\n  - to: a\n'));
    await y.local.write('fiches/b.md', sheet('b', 'todo', 'B.', 'links:\n  - to: a\n  - to: c\n'));
    await y.local.write('fiches/c.md', sheet('c', 'todo', 'C.', 'links:\n  - to: b\n'));
    await x.c.sync();
    expect((await y.c.sync()).conflicts).toEqual([]);
    await x.c.sync();
    for (const side of [x, y]) {
      const c = side.local.files.get('fiches/c.md')!;
      expect(c).toContain('to: a');
      expect(c).toContain('to: b');
    }
  });
});

describe('convergence (randomised)', () => {
  it('three clients making random non-overlapping edits end identical, with nothing lost', async () => {
    let seed = 42;
    const rand = (n: number): number => Math.floor(((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32) * n);
    for (let round = 0; round < 40; round++) {
      const remote = new MemoryRemote();
      const lines = Array.from({ length: 9 }, (_, i) => `line ${i} original`);
      const initial = { 'textes/t.md': sheet('t', 'draft', lines.join('\n')) };
      const clients = [await client(remote, initial), await client(remote), await client(remote)];
      await clients[0].c.sync();
      await clients[1].c.sync();
      await clients[2].c.sync();
      const marks: string[] = [];
      // each client owns lines 3k..3k+2, so edits never overlap
      for (let k = 0; k < 3; k++) {
        const text = clients[k].local.files.get('textes/t.md')!.split('\n');
        const idx = 3 + 3 * k + rand(3); // 3 front matter lines (---, id, status, ---) offset below
        const target = 4 + 3 * k + rand(3);
        void idx;
        text[target] = `${text[target]} MARK${k}r${round}`;
        marks.push(`MARK${k}r${round}`);
        await clients[k].local.write('textes/t.md', text.join('\n'));
      }
      const order = [0, 1, 2].sort(() => rand(3) - 1);
      for (let pass = 0; pass < 3; pass++) for (const k of order) await clients[k].c.sync();
      const results = clients.map((x) => x.local.files.get('textes/t.md'));
      expect(results[1]).toBe(results[0]);
      expect(results[2]).toBe(results[0]);
      for (const m of marks) expect(results[0]).toContain(m);
      expect(clients.every((x) => x.c.conflicts().length === 0)).toBe(true);
    }
  });
});
