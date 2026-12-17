import { describe, expect, it } from 'vitest';
import { WyonError } from './errors';
import { createMemoryStore } from './memory-store';
import { MIGRATIONS, migrateProject, type Migration } from './migrations';

const app = { statuses: [{ id: 'todo' }] };
const meta = (format: number): string => `format: ${format}\ntitle: T\nlanguage: fr\n`;

describe('migrateProject', () => {
  it('registers the statuses migration from format 1', () => {
    expect(MIGRATIONS.map((m) => m.from)).toEqual([1]);
  });

  it('chains the steps from the project format to the target, in order', async () => {
    const store = createMemoryStore({ 'wyon.yaml': meta(1) });
    const calls: number[] = [];
    const migrations: Migration[] = [2, 1].map((from) => ({
      from,
      run: async (ctx) => {
        calls.push(from);
        expect(ctx.app).toBe(app);
        await ctx.store.write(`m${from}.txt`, 'x');
      },
    }));
    const result = await migrateProject(store, app, { migrations, target: 3 });
    expect(calls).toEqual([1, 2]);
    expect(result).toEqual({ migrated: true, from: 1, to: 3, backupPath: '.wyon-backup' });
    expect(store.files.get('wyon.yaml')).toBe(meta(3));
  });

  it('writes wyon.yaml last', async () => {
    const store = createMemoryStore({ 'wyon.yaml': meta(1) });
    const migrations: Migration[] = [{ from: 1, run: async (c) => c.store.write('a.txt', 'a') }];
    await migrateProject(store, app, { migrations, target: 2 });
    expect(store.writes.filter((path) => !path.startsWith('.wyon-backup/'))).toEqual(['a.txt', 'wyon.yaml']);
  });

  it('leaves wyon.yaml at the old format when a step fails', async () => {
    const store = createMemoryStore({ 'wyon.yaml': meta(1) });
    const migrations: Migration[] = [
      { from: 1, run: async () => undefined },
      { from: 2, run: async () => { throw new Error('boom'); } },
    ];
    await expect(migrateProject(store, app, { migrations, target: 3 })).rejects.toThrow('boom');
    expect(store.files.get('wyon.yaml')).toBe(meta(1));
  });

  it('is idempotent: a second run does nothing', async () => {
    const store = createMemoryStore({ 'wyon.yaml': meta(1) });
    let runs = 0;
    const migrations: Migration[] = [{ from: 1, run: async () => { runs++; } }];
    await migrateProject(store, app, { migrations, target: 2 });
    const again = await migrateProject(store, app, { migrations, target: 2 });
    expect(runs).toBe(1);
    expect(again).toEqual({ migrated: false, from: 2, to: 2 });
  });

  it('does not touch an up-to-date or newer project', async () => {
    for (const format of [2, 5]) {
      const store = createMemoryStore({ 'wyon.yaml': meta(format) });
      const result = await migrateProject(store, app, { migrations: [], target: 2 });
      expect(result.migrated).toBe(false);
      expect(store.writes).toEqual([]);
    }
  });

  it('fails with migration-failed when a step is missing', async () => {
    const store = createMemoryStore({ 'wyon.yaml': meta(1) });
    const error = await migrateProject(store, app, { migrations: [], target: 2 }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(WyonError);
    expect((error as WyonError).code).toBe('migration-failed');
    expect(store.writes).toEqual([]);
  });

  it('rejects a folder without wyon.yaml', async () => {
    const error = await migrateProject(createMemoryStore(), app).catch((e: unknown) => e);
    expect((error as WyonError).code).toBe('not-a-project');
  });

  describe('backup and rollback', () => {
    const project = (): Record<string, string> => ({
      'wyon.yaml': meta(1),
      'plan.yaml': 'plan',
      'fiches/a.md': 'sheet',
      'textes/t.md': 'text',
      'inbox/n.md': 'note',
      'inbox/.trash/d.md': 'deleted',
      'versions/v1.json': 'history',
      'README.md': 'unrelated',
    });
    const rewrite: Migration = {
      from: 1,
      run: async ({ store }) => {
        await store.write('fiches/a.md', 'changed');
        await store.write('fiches/new.md', 'created');
        await store.write('plan.yaml', 'changed');
        await store.write('created.txt', 'created');
        await store.remove('textes/t.md');
      },
    };

    it('copies the project into .wyon-backup, versions excluded, with the original format', async () => {
      const store = createMemoryStore(project());
      const result = await migrateProject(store, app, { migrations: [rewrite], target: 2 });
      expect(result.backupPath).toBe('.wyon-backup');
      const backup = [...store.files.keys()].filter((path) => path.startsWith('.wyon-backup/')).sort();
      expect(backup).toEqual([
        '.wyon-backup/FORMAT',
        '.wyon-backup/fiches/a.md',
        '.wyon-backup/inbox/.trash/d.md',
        '.wyon-backup/inbox/n.md',
        '.wyon-backup/plan.yaml',
        '.wyon-backup/textes/t.md',
        '.wyon-backup/wyon.yaml',
      ]);
      expect(store.files.get('.wyon-backup/FORMAT')).toBe('1');
      expect(store.files.get('.wyon-backup/fiches/a.md')).toBe('sheet');
      expect(store.files.get('.wyon-backup/wyon.yaml')).toBe(meta(1));
    });

    it('keeps the backup after a successful migration', async () => {
      const store = createMemoryStore(project());
      await migrateProject(store, app, { migrations: [rewrite], target: 2 });
      expect(store.files.get('fiches/a.md')).toBe('changed');
      expect(store.files.get('.wyon-backup/fiches/a.md')).toBe('sheet');
    });

    it('keeps a single backup: the previous one is replaced', async () => {
      const store = createMemoryStore({ ...project(), '.wyon-backup/fiches/old.md': 'old', '.wyon-backup/FORMAT': '0' });
      await migrateProject(store, app, { migrations: [rewrite], target: 2 });
      expect(store.files.has('.wyon-backup/fiches/old.md')).toBe(false);
      expect(store.files.get('.wyon-backup/FORMAT')).toBe('1');
    });

    it('does not back up an up-to-date project', async () => {
      const store = createMemoryStore({ ...project(), 'wyon.yaml': meta(2) });
      await migrateProject(store, app, { migrations: [rewrite], target: 2 });
      expect([...store.files.keys()].some((path) => path.startsWith('.wyon-backup/'))).toBe(false);
    });

    it('restores the project exactly when a step fails', async () => {
      const store = createMemoryStore(project());
      const before = new Map(store.files);
      const failing: Migration = {
        from: 2,
        run: async ({ store: s }) => {
          await s.write('inbox/extra.md', 'created');
          throw new Error('boom');
        },
      };
      const error = await migrateProject(store, app, { migrations: [rewrite, failing], target: 3 }).catch(
        (e: unknown) => e,
      );
      expect(error).toBeInstanceOf(WyonError);
      expect((error as WyonError).code).toBe('migration-failed');
      const restored = new Map([...store.files].filter(([path]) => !path.startsWith('.wyon-backup/')));
      expect(restored).toEqual(before);
    });

    it('reports the backup path when the restore fails too', async () => {
      const store = createMemoryStore(project());
      const failing: Migration = {
        from: 1,
        run: async () => {
          store.failWritesWhen((path) => !path.startsWith('.wyon-backup/'));
          throw new Error('boom');
        },
      };
      const error = await migrateProject(store, app, { migrations: [failing], target: 2 }).catch((e: unknown) => e);
      expect(error).toBeInstanceOf(WyonError);
      expect((error as WyonError).code).toBe('migration-failed');
      expect((error as WyonError).message).toContain('.wyon-backup');
    });

    it('fails with migration-failed when the backup cannot be written', async () => {
      const store = createMemoryStore(project());
      store.failWritesWhen((path) => path.startsWith('.wyon-backup/'));
      const error = await migrateProject(store, app, { migrations: [rewrite], target: 2 }).catch((e: unknown) => e);
      expect((error as WyonError).code).toBe('migration-failed');
      expect(store.files.get('fiches/a.md')).toBe('sheet');
    });
  });
});
