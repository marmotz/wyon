import { mkdir, mkdtemp, readFile, readdir, stat, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkProject, ProjectService } from '@wyon/core';
import { createFsStore } from './fs-store';

async function project(files: Record<string, string>): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'wyon-fs-'));
  for (const [path, content] of Object.entries(files)) {
    await mkdir(join(dir, path, '..'), { recursive: true });
    await writeFile(join(dir, path), content);
  }
  return dir;
}

describe('fs store (the shell side of the ProjectStore port)', () => {
  it('lists files only, sorted, and reads them', async () => {
    const dir = await project({ 'fiches/b.md': 'B', 'fiches/a.md': 'A', 'fiches/sub/c.md': 'C' });
    const store = createFsStore(dir);
    expect(await store.list('fiches')).toEqual(['a.md', 'b.md']);
    expect(await store.read('fiches/a.md')).toBe('A');
  });

  it('gives an empty list for a missing folder and lists the root', async () => {
    const dir = await project({ 'wyon.yaml': 'x' });
    const store = createFsStore(dir);
    expect(await store.list('fiches')).toEqual([]);
    expect(await store.list('')).toEqual(['wyon.yaml']);
    expect(await store.list('wyon.yaml/inside')).toEqual([]);
  });

  it('gives the modification time of a file, or undefined for a missing one', async () => {
    const store = createFsStore(await project({ 'fiches/a.md': 'A' }));
    const at = await store.modifiedAt?.('fiches/a.md');
    expect(Math.abs(Date.now() - Date.parse(at ?? ''))).toBeLessThan(60_000);
    expect(await store.modifiedAt?.('fiches/none.md')).toBeUndefined();
    await expect(store.modifiedAt?.('../x')).rejects.toThrow(/leaves the project folder/);
  });

  it('refuses to leave the project folder', async () => {
    const store = createFsStore(await project({ 'fiches/a.md': 'A' }));
    await expect(store.read('../secret.txt')).rejects.toThrow(/leaves the project folder/);
    await expect(store.list('../..')).rejects.toThrow(/leaves the project folder/);
    await expect(store.read('/etc/passwd')).rejects.toThrow(/leaves the project folder/);
    await expect(store.write('../evil.md', 'x')).rejects.toThrow(/leaves the project folder/);
    await expect(store.write('fiches/../../evil.md', 'x')).rejects.toThrow(/leaves the project folder/);
    await expect(store.remove('../x')).rejects.toThrow(/leaves the project folder/);
    await expect(store.exists('../x')).rejects.toThrow(/leaves the project folder/);
  });

  it('does not let a symbolic link lead out of the project folder', async () => {
    const outside = await project({ 'secret.txt': 'top secret' });
    const dir = await project({ 'fiches/a.md': 'A' });
    await symlink(outside, join(dir, 'escape'));
    await symlink(join(outside, 'secret.txt'), join(dir, 'fiches', 'leak.md'));
    const store = createFsStore(dir);
    await expect(store.read('escape/secret.txt')).rejects.toThrow(/leaves the project folder/);
    await expect(store.read('fiches/leak.md')).rejects.toThrow(/leaves the project folder/);
    await expect(store.write('escape/new.md', 'x')).rejects.toThrow(/leaves the project folder/);
    await expect(store.list('escape')).rejects.toThrow(/leaves the project folder/);
    await expect(readdir(outside)).resolves.toEqual(['secret.txt']);
  });

  it('allows a symbolic link that stays inside the project', async () => {
    const dir = await project({ 'real/a.md': 'A' });
    await symlink(join(dir, 'real'), join(dir, 'alias'));
    expect(await createFsStore(dir).read('alias/a.md')).toBe('A');
  });

  it('writes a new file, creating the folders', async () => {
    const dir = await project({});
    const store = createFsStore(dir);
    await store.write('textes/.versions/abc/v1.md', 'hello');
    expect(await readFile(join(dir, 'textes/.versions/abc/v1.md'), 'utf8')).toBe('hello');
    expect(await store.exists('textes/.versions/abc/v1.md')).toBe(true);
    expect(await store.exists('textes/.versions/abc')).toBe(false);
    expect(await store.exists('nothing/here.md')).toBe(false);
  });

  it('replaces a file whole and leaves no temporary file behind', async () => {
    const dir = await project({ 'fiches/a.md': 'old content that is long' });
    const store = createFsStore(dir);
    await store.write('fiches/a.md', 'new');
    expect(await readFile(join(dir, 'fiches/a.md'), 'utf8')).toBe('new');
    expect(await readdir(join(dir, 'fiches'))).toEqual(['a.md']);
  });

  it('writes atomically: a failed write keeps the old content and cleans up', async () => {
    const dir = await project({ 'fiches/a.md': 'precious' });
    const store = createFsStore(dir);
    // A directory where the file is expected makes the final rename fail after the temporary file was written.
    await mkdir(join(dir, 'fiches', 'dir.md'));
    await expect(store.write('fiches/dir.md', 'x')).rejects.toBeDefined();
    expect(await readdir(join(dir, 'fiches'))).toEqual(['a.md', 'dir.md']);
    expect(await readFile(join(dir, 'fiches/a.md'), 'utf8')).toBe('precious');
    expect((await stat(join(dir, 'fiches', 'dir.md'))).isDirectory()).toBe(true);
  });

  it('keeps every concurrent write whole (never a mix of two)', async () => {
    const dir = await project({});
    const store = createFsStore(dir);
    const contents = Array.from({ length: 20 }, (_, i) => `${i}`.repeat(5000));
    await Promise.all(contents.map((c) => store.write('a.md', c)));
    expect(contents).toContain(await readFile(join(dir, 'a.md'), 'utf8'));
    expect(await store.list('')).toEqual(['a.md']);
  });

  it('hides leftover temporary files from listings', async () => {
    const dir = await project({ 'fiches/a.md': 'A', 'fiches/a.md.wyon-tmp-deadbeef': 'half' });
    expect(await createFsStore(dir).list('fiches')).toEqual(['a.md']);
  });

  it('refuses to write the project root', async () => {
    await expect(createFsStore(await project({})).write('', 'x')).rejects.toThrow();
  });

  it('removes files, tolerates missing ones, refuses folders', async () => {
    const dir = await project({ 'fiches/a.md': 'A', 'fiches/sub/b.md': 'B' });
    const store = createFsStore(dir);
    await store.remove('fiches/a.md');
    await store.remove('fiches/a.md');
    await store.remove('nothing/at/all.md');
    expect(await store.exists('fiches/a.md')).toBe(false);
    await expect(store.remove('fiches/sub')).rejects.toBeDefined();
    expect(await store.exists('fiches/sub/b.md')).toBe(true);
  });

  it('round-trips binary content, creating the folders', async () => {
    const dir = await project({});
    const store = createFsStore(dir);
    const bytes = new Uint8Array(Array.from({ length: 256 }, (_, i) => i)); // every byte value, not valid UTF-8
    await store.writeBytes('avatars/x.png', bytes);
    expect(new Uint8Array(await readFile(join(dir, 'avatars/x.png')))).toEqual(bytes);
    expect(await store.readBytes('avatars/x.png')).toEqual(bytes);
    expect(await store.exists('avatars/x.png')).toBe(true);
    expect(await store.list('avatars')).toEqual(['x.png']);
    await store.writeBytes('avatars/x.png', new Uint8Array([7]));
    expect(await store.readBytes('avatars/x.png')).toEqual(new Uint8Array([7]));
    expect(await readdir(join(dir, 'avatars'))).toEqual(['x.png']);
    await expect(store.readBytes('avatars/missing.png')).rejects.toBeDefined();
  });

  it('refuses binary paths that leave the project folder, symbolic links included', async () => {
    const outside = await project({ 'secret.bin': 'top secret' });
    const dir = await project({});
    await symlink(outside, join(dir, 'escape'));
    const store = createFsStore(dir);
    const bytes = new Uint8Array([1, 2]);
    await expect(store.writeBytes('../evil.png', bytes)).rejects.toThrow(/leaves the project folder/);
    await expect(store.writeBytes('/evil.png', bytes)).rejects.toThrow(/leaves the project folder/);
    await expect(store.writeBytes('escape/new.png', bytes)).rejects.toThrow(/leaves the project folder/);
    await expect(store.readBytes('../secret.bin')).rejects.toThrow(/leaves the project folder/);
    await expect(store.readBytes('escape/secret.bin')).rejects.toThrow(/leaves the project folder/);
    await expect(store.writeBytes('', bytes)).rejects.toThrow();
    await expect(readdir(outside)).resolves.toEqual(['secret.bin']);
  });

  it('writes binary content atomically: a failed write keeps the old bytes and cleans up', async () => {
    const dir = await project({});
    const store = createFsStore(dir);
    await store.writeBytes('avatars/a.png', new Uint8Array([1, 2, 3]));
    await mkdir(join(dir, 'avatars', 'dir.png'));
    await expect(store.writeBytes('avatars/dir.png', new Uint8Array([9]))).rejects.toBeDefined();
    expect(await readdir(join(dir, 'avatars'))).toEqual(['a.png', 'dir.png']);
    expect(await store.readBytes('avatars/a.png')).toEqual(new Uint8Array([1, 2, 3]));
    const contents = Array.from({ length: 20 }, (_, i) => new Uint8Array(5000).fill(i));
    await Promise.all(contents.map((c) => store.writeBytes('avatars/c.png', c)));
    const final = await store.readBytes('avatars/c.png');
    expect(contents.some((c) => c.length === final.length && c.every((b, i) => b === final[i]))).toBe(true);
    expect(await store.list('avatars')).toEqual(['a.png', 'c.png']);
  });

  it('runs the legacy core check on a real folder', async () => {
    const dir = await project({
      'fiches/a.md': '---\nid: a\nlinks: [{to: b}]\n---\nA\n',
      'fiches/b.md': '---\nid: b\nlinks: []\n---\nB\n',
    });
    const report = await checkProject(createFsStore(dir));
    expect(report.sheets).toBe(2);
    expect(report.issues).toEqual([{ kind: 'missing-reverse', from: 'a', to: 'b' }]);
  });

  it('runs the whole project service on a real folder, then reopens it', async () => {
    const dir = await project({});
    const service = await ProjectService.create(createFsStore(dir), { title: 'Disk novel' });
    const marie = await service.createSheet({ type: 'character', title: 'Marie' });
    const paul = await service.createSheet({ type: 'character', title: 'Paul' });
    await service.linkSheets(marie.id, paul.id, { fromA: 'sister of' });
    const section = await service.createSection({ title: 'Part' });
    const text = await service.createText({ title: 'Chapter', parentId: section.id });
    await service.saveText(text.id, 'Prose.');
    const note = await service.captureNote('Idea\nbody');
    await service.classifyNote(note.id, { kind: 'sheet', type: 'idea' });
    const reopened = await ProjectService.open(createFsStore(dir));
    expect(reopened.meta.title).toBe('Disk novel');
    expect(reopened.report).toMatchObject({ sheets: 3, texts: 1, notes: 0, problems: [] });
    expect((await reopened.service.getText(text.id)).body).toBe('Prose.\n');
    expect(await readFile(join(dir, 'fiches', 'marie.md'), 'utf8')).toContain('label: sister of');
    expect(await readdir(dir)).toEqual(expect.arrayContaining(['fiches', 'plan.yaml', 'textes', 'wyon.yaml']));
  });

  it('reads at the root of a disk, which already ends with a separator', async () => {
    await expect(createFsStore('/').exists('no-such-file.yaml')).resolves.toBe(false);
  });
});
