import { mkdir, mkdtemp, readFile, readdir, rename, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { directoryExists, diskFiles } from './files';

async function temp(): Promise<string> {
  return mkdtemp(join(tmpdir(), 'wyon-files-'));
}

describe('files chosen by the author', () => {
  it('writes text and bytes, replacing an existing file whole and leaving no temporary file', async () => {
    const dir = await temp();
    const target = join(dir, 'book.md');
    await writeFile(target, 'old content that is longer than the new one');
    await diskFiles.writeFile(target, 'new');
    expect(await readFile(target, 'utf8')).toBe('new');
    await diskFiles.writeFile(join(dir, 'book.bin'), new Uint8Array([0, 1, 2, 255]));
    expect([...(await readFile(join(dir, 'book.bin')))]).toEqual([0, 1, 2, 255]);
    expect((await readdir(dir)).sort()).toEqual(['book.bin', 'book.md']);
  });

  it('keeps the old file when the write cannot complete', async () => {
    const dir = await temp();
    const target = join(dir, 'book.md');
    await writeFile(target, 'precious');
    await mkdir(join(dir, 'blocked'));
    // renaming a file over a directory fails: the target must be untouched and no temporary file left behind
    await expect(diskFiles.writeFile(join(dir, 'blocked'), 'x')).rejects.toThrow();
    expect(await readFile(target, 'utf8')).toBe('precious');
    expect((await readdir(dir)).sort()).toEqual(['blocked', 'book.md']);
  });

  it('refuses to write into a folder that does not exist', async () => {
    const dir = await temp();
    await expect(diskFiles.writeFile(join(dir, 'nope', 'x.md'), 'x')).rejects.toThrow();
  });

  it('reads a file as bytes, within the size limit', async () => {
    const dir = await temp();
    await writeFile(join(dir, 'a.docx'), Buffer.from([80, 75, 3, 4]));
    expect([...(await diskFiles.readFile(join(dir, 'a.docx'), 100))]).toEqual([80, 75, 3, 4]);
    await expect(diskFiles.readFile(join(dir, 'a.docx'), 3)).rejects.toThrow(/too large/);
  });

  it('refuses a folder, a missing file, and follows a link to a regular file only', async () => {
    const dir = await temp();
    await expect(diskFiles.readFile(dir, 100)).rejects.toThrow(/not a file/);
    await expect(diskFiles.readFile(join(dir, 'missing'), 100)).rejects.toThrow();
    await writeFile(join(dir, 'real'), 'x');
    await symlink(join(dir, 'real'), join(dir, 'link'));
    expect(new TextDecoder().decode(await diskFiles.readFile(join(dir, 'link'), 100))).toBe('x');
  });
});

describe('directoryExists', () => {
  it('is true for an existing folder and false once it is deleted or renamed', async () => {
    const dir = await temp();
    const folder = join(dir, 'book');
    await mkdir(folder);
    expect(await directoryExists(folder)).toBe(true);
    await rename(folder, join(dir, 'renamed'));
    expect(await directoryExists(folder)).toBe(false);
    await rm(join(dir, 'renamed'), { recursive: true });
    expect(await directoryExists(join(dir, 'renamed'))).toBe(false);
  });

  it('follows symbolic links: a valid one is kept, a broken one or one to a file is not', async () => {
    const dir = await temp();
    await mkdir(join(dir, 'real'));
    await writeFile(join(dir, 'file.txt'), 'x');
    await symlink(join(dir, 'real'), join(dir, 'valid'), 'dir');
    await symlink(join(dir, 'missing'), join(dir, 'broken'));
    await symlink(join(dir, 'file.txt'), join(dir, 'to-file'));
    expect(await directoryExists(join(dir, 'valid'))).toBe(true);
    expect(await directoryExists(join(dir, 'broken'))).toBe(false);
    expect(await directoryExists(join(dir, 'to-file'))).toBe(false);
  });

  it('is false when a parent is a file, and false for a plain file', async () => {
    const dir = await temp();
    await writeFile(join(dir, 'file.txt'), 'x');
    expect(await directoryExists(join(dir, 'file.txt', 'child'))).toBe(false);
    expect(await directoryExists(join(dir, 'file.txt'))).toBe(false);
  });
});
