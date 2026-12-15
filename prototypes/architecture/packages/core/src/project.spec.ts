import { describe, expect, it } from 'vitest';
import { checkProject } from './project';
import type { ProjectStore } from './ports';

function memoryStore(files: Record<string, string>): ProjectStore {
  return {
    async list(dir) {
      return Object.keys(files)
        .filter((p) => p.startsWith(`${dir}/`) && !p.slice(dir.length + 1).includes('/'))
        .map((p) => p.slice(dir.length + 1))
        .sort();
    },
    async read(path) {
      const content = files[path];
      if (content === undefined) throw new Error('not found');
      return content;
    },
  };
}

const sheet = (id: string, links: string): string => `---\nid: ${id}\nlinks: ${links}\n---\nBody of ${id}.\n`;

describe('checkProject (core, through the store port)', () => {
  it('reports no issue for consistent links', async () => {
    const report = await checkProject(
      memoryStore({ 'fiches/a.md': sheet('a', '[{to: b, label: knows}]'), 'fiches/b.md': sheet('b', '[{to: a}]') }),
    );
    expect(report).toEqual({ sheets: 2, issues: [], unreadable: [] });
  });

  it('finds a one-sided link and an unknown target', async () => {
    const report = await checkProject(
      memoryStore({ 'fiches/a.md': sheet('a', '[{to: b}, {to: ghost}]'), 'fiches/b.md': sheet('b', '[]') }),
    );
    expect(report.issues.map((i) => `${i.kind}:${i.from}>${i.to}`).sort()).toEqual(['missing-reverse:a>b', 'unknown-target:a>ghost']);
  });

  it('tolerates unreadable files without stopping', async () => {
    const report = await checkProject(
      memoryStore({
        'fiches/a.md': sheet('a', '[]'),
        'fiches/no-header.md': 'just prose',
        'fiches/no-id.md': '---\ntitle: x\n---\n',
        'fiches/bad.md': '---\nid: [unclosed\n---\n',
        'fiches/notes.txt': 'ignored',
      }),
    );
    expect(report.sheets).toBe(1);
    expect(report.unreadable.map((u) => `${u.path}: ${u.reason}`).sort()).toEqual([
      'fiches/bad.md: no readable front matter',
      'fiches/no-header.md: no readable front matter',
      'fiches/no-id.md: no id',
    ]);
  });

  it('handles a project without a sheets folder', async () => {
    expect(await checkProject(memoryStore({}))).toEqual({ sheets: 0, issues: [], unreadable: [] });
  });

  it('ignores malformed link entries instead of failing', async () => {
    const report = await checkProject(memoryStore({ 'fiches/a.md': sheet('a', '[42, {label: x}, {to: 7}]') }));
    expect(report).toEqual({ sheets: 1, issues: [], unreadable: [] });
  });
});
