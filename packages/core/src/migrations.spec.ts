import { describe, expect, it } from 'vitest';
import { WyonError } from './errors';
import { createMemoryStore } from './memory-store';
import { MIGRATIONS, migrateProject, type Migration } from './migrations';

const app = { statuses: [{ id: 'todo' }] };
const meta = (format: number): string => `format: ${format}\ntitle: T\nlanguage: fr\n`;

describe('migrateProject', () => {
  it('has no registered migration yet', () => {
    expect(MIGRATIONS).toEqual([]);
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
    expect(result).toEqual({ migrated: true, from: 1, to: 3 });
    expect(store.files.get('wyon.yaml')).toBe(meta(3));
  });

  it('writes wyon.yaml last', async () => {
    const store = createMemoryStore({ 'wyon.yaml': meta(1) });
    const migrations: Migration[] = [{ from: 1, run: async (c) => c.store.write('a.txt', 'a') }];
    await migrateProject(store, app, { migrations, target: 2 });
    expect(store.writes).toEqual(['a.txt', 'wyon.yaml']);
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
});
