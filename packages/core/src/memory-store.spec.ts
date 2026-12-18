import { describe, expect, it } from 'vitest';
import { createMemoryStore } from './memory-store';

describe('memory store (the test side of the ProjectStore port)', () => {
  it('reports when a file was last written, nothing for files given at the start or missing ones', async () => {
    const store = createMemoryStore({ 'a.md': 'A' });
    expect(await store.modifiedAt?.('a.md')).toBeUndefined();
    await store.write('a.md', 'A2');
    expect(Number.isNaN(Date.parse((await store.modifiedAt?.('a.md')) ?? ''))).toBe(false);
    await store.remove('a.md');
    expect(await store.modifiedAt?.('a.md')).toBeUndefined();
  });

  it('writes, reads, lists files directly inside a folder and checks existence', async () => {
    const store = createMemoryStore({ 'fiches/b.md': 'B' });
    await store.write('fiches/a.md', 'A');
    await store.write('fiches/sub/c.md', 'C');
    await store.write('wyon.yaml', 'W');
    expect(await store.read('fiches/a.md')).toBe('A');
    expect(await store.list('fiches')).toEqual(['a.md', 'b.md']);
    expect(await store.list('')).toEqual(['wyon.yaml']);
    expect(await store.list('nothing')).toEqual([]);
    expect(await store.exists('fiches/a.md')).toBe(true);
    expect(await store.exists('fiches')).toBe(false);
  });

  it('replaces a file whole and rejects reading a missing one', async () => {
    const store = createMemoryStore({ 'a.md': 'old' });
    await store.write('a.md', 'new');
    expect(await store.read('a.md')).toBe('new');
    await expect(store.read('missing.md')).rejects.toThrow(/not found/);
  });

  it('removes files and tolerates removing a missing one', async () => {
    const store = createMemoryStore({ 'a.md': 'A' });
    await store.remove('a.md');
    await store.remove('a.md');
    expect(await store.exists('a.md')).toBe(false);
    expect(store.removals).toEqual(['a.md']);
  });

  it('refuses paths that leave the project folder, like the disk adapter', async () => {
    const store = createMemoryStore();
    await expect(store.read('../x')).rejects.toThrow(/leaves the project folder/);
    await expect(store.write('/abs', 'x')).rejects.toThrow(/leaves the project folder/);
    await expect(store.remove('a/../../x')).rejects.toThrow(/leaves the project folder/);
    await expect(store.list('..')).rejects.toThrow(/leaves the project folder/);
    await expect(store.write('', 'x')).rejects.toThrow(/root/);
  });

  it('records writes and can simulate a failing disk', async () => {
    const store = createMemoryStore();
    await store.write('a.md', '1');
    store.failWritesWhen((p) => p.startsWith('b'));
    await expect(store.write('b.md', '2')).rejects.toThrow(/write failed/);
    expect(await store.exists('b.md')).toBe(false);
    store.failWritesWhen(null);
    await store.write('b.md', '2');
    expect(store.writes).toEqual(['a.md', 'b.md']);
  });

  it('writes, reads, lists, replaces and removes binary files', async () => {
    const store = createMemoryStore({ 'fiches/a.md': 'A' });
    const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 255]);
    await store.writeBytes('avatars/x.png', bytes);
    expect(await store.readBytes('avatars/x.png')).toEqual(bytes);
    expect(await store.exists('avatars/x.png')).toBe(true);
    expect(await store.list('avatars')).toEqual(['x.png']);
    // the store keeps its own copy: mutating the input or the result changes nothing
    bytes[0] = 0;
    expect((await store.readBytes('avatars/x.png'))[0]).toBe(0x89);
    await store.writeBytes('avatars/x.png', new Uint8Array([1]));
    expect(await store.readBytes('avatars/x.png')).toEqual(new Uint8Array([1]));
    await store.remove('avatars/x.png');
    expect(await store.exists('avatars/x.png')).toBe(false);
    expect(store.removals).toEqual(['avatars/x.png']);
    await expect(store.readBytes('avatars/x.png')).rejects.toThrow(/not found/);
  });

  it('keeps a path either text or binary, and applies the path and failure rules to bytes too', async () => {
    const store = createMemoryStore();
    await store.write('a', 'text');
    await store.writeBytes('a', new Uint8Array([1]));
    expect(store.files.has('a')).toBe(false);
    await store.write('a', 'text again');
    expect(store.binaries.has('a')).toBe(false);
    await expect(store.readBytes('../x')).rejects.toThrow(/leaves the project folder/);
    await expect(store.writeBytes('/abs', new Uint8Array())).rejects.toThrow(/leaves the project folder/);
    await expect(store.writeBytes('', new Uint8Array())).rejects.toThrow(/root/);
    store.failWritesWhen((p) => p === 'b');
    await expect(store.writeBytes('b', new Uint8Array())).rejects.toThrow(/write failed/);
    expect(await store.exists('b')).toBe(false);
  });
});
