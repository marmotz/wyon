import { describe, expect, it } from 'vitest';
import { applyHunk } from './diff';
import { compareWithCurrent, listVersions, readVersion, saveVersion, versionsDir, type VersionStore } from './store';

const OLD = 'Marie walked along the harbour at dawn.\nThe fog lifted slowly and the old lighthouse appeared.\nShe counted the boats.\n';
const NOW = 'Marie walked along the harbour at dawn.\nThe fog lifted slowly and the ancient lighthouse appeared above the roofs.\nShe counted the boats.\nThen she went home.\n';

/** In-memory store: a map from path to content. */
class MemoryStore implements VersionStore {
  readonly files = new Map<string, string>();
  async list(dir: string): Promise<string[]> {
    const prefix = `${dir}/`;
    return [...this.files.keys()].filter((p) => p.startsWith(prefix) && !p.slice(prefix.length).includes('/')).map((p) => p.slice(prefix.length));
  }
  async read(path: string): Promise<string> {
    const content = this.files.get(path);
    if (content === undefined) throw new Error(`missing ${path}`);
    return content;
  }
  async write(path: string, content: string): Promise<void> {
    this.files.set(path, content);
  }
  async remove(path: string): Promise<void> {
    this.files.delete(path);
  }
}

const FILE = 'texts/chapter-1.md';
const t = (n: number): Date => new Date(Date.UTC(2026, 11, 15, 10, 0, n));

describe('versionsDir', () => {
  it('sits next to the versioned file, named by text id', () => {
    expect(versionsDir('texts/chapter-1.md', 'txt-1')).toBe('texts/.versions/txt-1');
    expect(versionsDir('chapter-1.md', 'txt-1')).toBe('.versions/txt-1');
  });
});

describe('versions through a store', () => {
  it('saves a readable snapshot next to the file', async () => {
    const store = new MemoryStore();
    const id = await saveVersion(store, FILE, 'txt-1', OLD, t(1));
    expect(id).toBe('2026-12-15T10-00-01-000');
    expect(store.files.get(`texts/.versions/txt-1/${id}.md`)).toBe(OLD);
  });

  it('does not save when nothing changed since the last version', async () => {
    const store = new MemoryStore();
    await saveVersion(store, FILE, 'txt-1', OLD, t(1));
    expect(await saveVersion(store, FILE, 'txt-1', OLD, t(2))).toBeNull();
    expect(store.files.size).toBe(1);
  });

  it('keeps the 10 most recent versions by default, or any configured number', async () => {
    const store = new MemoryStore();
    for (let i = 0; i < 14; i++) await saveVersion(store, FILE, 'txt-1', `version ${i}\n`, t(i));
    const names = (await store.list(versionsDir(FILE, 'txt-1'))).sort();
    expect(names).toHaveLength(10);
    expect(await readVersion(store, FILE, 'txt-1', names[0].slice(0, -3))).toBe('version 4\n');
    await saveVersion(store, FILE, 'txt-1', 'version 14\n', t(14), 3);
    expect(store.files.size).toBe(3);
  });

  it('an unlimited setting (0) keeps everything', async () => {
    const store = new MemoryStore();
    for (let i = 0; i < 12; i++) await saveVersion(store, FILE, 'txt-1', `v${i}\n`, t(i), 0);
    expect(store.files.size).toBe(12);
  });

  it('two saves in the same millisecond do not overwrite each other', async () => {
    const store = new MemoryStore();
    await saveVersion(store, FILE, 'txt-1', 'a\n', t(1));
    await saveVersion(store, FILE, 'txt-1', 'b\n', t(1));
    expect(store.files.size).toBe(2);
  });

  it('keeps versions of different texts apart', async () => {
    const store = new MemoryStore();
    await saveVersion(store, FILE, 'txt-1', 'a\n', t(1));
    await saveVersion(store, FILE, 'txt-2', 'a\n', t(1));
    expect(store.files.size).toBe(2);
  });

  it('lists versions newest first with additions and removals since each one', async () => {
    const store = new MemoryStore();
    await saveVersion(store, FILE, 'txt-1', OLD, t(1));
    await saveVersion(store, FILE, 'txt-1', 'Marie walked.\n', t(2));
    const list = await listVersions(store, FILE, 'txt-1', NOW);
    expect(list.map((v) => v.savedAt.toISOString())).toEqual(['2026-12-15T10:00:02.000Z', '2026-12-15T10:00:01.000Z']);
    expect(list[1]).toMatchObject({ added: 8, removed: 1 });
    expect(list[0].added).toBeGreaterThan(list[1].added);
  });

  it('lists nothing for a text without history', async () => {
    expect(await listVersions(new MemoryStore(), FILE, 'unknown', 'x')).toEqual([]);
  });

  it('compares a stored version with the current text, then restores one block', async () => {
    const store = new MemoryStore();
    const id = (await saveVersion(store, FILE, 'txt-1', OLD, t(1)))!;
    const hunks = await compareWithCurrent(store, FILE, 'txt-1', id, NOW);
    expect(hunks).toHaveLength(2);
    expect(applyHunk(NOW, hunks[1])).toBe(NOW.replace('Then she went home.\n', ''));
  });
});
