import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkProject } from '@wyon/core';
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

  it('gives an empty list for a missing folder', async () => {
    expect(await createFsStore(await project({})).list('fiches')).toEqual([]);
  });

  it('refuses to leave the project folder', async () => {
    const store = createFsStore(await project({ 'fiches/a.md': 'A' }));
    await expect(store.read('../secret.txt')).rejects.toThrow(/leaves the project folder/);
    await expect(store.list('../..')).rejects.toThrow(/leaves the project folder/);
    await expect(store.read('/etc/passwd')).rejects.toThrow(/leaves the project folder/);
  });

  it('runs the core check on a real folder', async () => {
    const dir = await project({
      'fiches/a.md': '---\nid: a\nlinks: [{to: b}]\n---\nA\n',
      'fiches/b.md': '---\nid: b\nlinks: []\n---\nB\n',
    });
    const report = await checkProject(createFsStore(dir));
    expect(report.sheets).toBe(2);
    expect(report.issues).toEqual([{ kind: 'missing-reverse', from: 'a', to: 'b' }]);
  });
});
