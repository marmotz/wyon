import { describe, expect, it } from 'vitest';
import type { Problem, ProblemKind } from './consistency';
import { createMemoryStore } from './memory-store';
import { ProjectService } from './project-service';
import { REPAIR_BACKUP_DIR } from './repair';

const sheet = (id: string, extra = '', type = 'idea'): string => `---\nid: ${id}\ntype: ${type}\ntitle: ${id}\n${extra}---\n`;
const text = (id: string, extra = ''): string => `---\nid: ${id}\ntitle: ${id}\n${extra}---\n`;

async function open(files: Record<string, string>) {
  const store = createMemoryStore({ 'wyon.yaml': 'format: 2\ntitle: T\n', ...files });
  let n = 0;
  const { service } = await ProjectService.open(store, { newId: () => `new${n++}`, now: () => new Date('2026-01-02T03:04:05.000Z') });
  const problems = async (): Promise<readonly Problem[]> => (await service.check()).problems;
  const find = async (kind: ProblemKind): Promise<Problem> => (await problems()).find((p) => p.kind === kind)!;
  return { store, service, problems, find, read: (path: string) => store.read(path) };
}

describe('repairing one problem at a time', () => {
  it('offers a repair for every kind of problem and ends with a consistent project', async () => {
    const p = await open({
      'wyon.yaml': 'format: 99\ntitle: T\n',
      'fiches/no-head.md': 'Just prose.\n',
      'fiches/no-id.md': '---\ntype: idea\ntitle: x\n---\n',
      'fiches/twin-a.md': sheet('twin'),
      'fiches/twin-b.md': sheet('twin'),
      'fiches/type.md': sheet('type', '', 'dragon'),
      'fiches/doc.md': sheet('doc', 'docType: rumor\nsuperpower: yes\nrelated:\n  - ghost\n', 'documentation'),
      'fiches/links.md': sheet('links', 'links:\n  - to: ghost\n  - to: target\n  - to: links\n  - to: back\n  - to: back\n'),
      'fiches/back.md': sheet('back', 'links:\n  - to: links\n'),
      'fiches/target.md': sheet('target'),
      'fiches/e1.md': sheet('e1', 'date: 2020\nafter:\n  - e2\n', 'event'),
      'fiches/e2.md': sheet('e2', 'date: 2025\nbefore:\n  - e1\n', 'event'),
      'fiches/e3.md': sheet('e3', 'after:\n  - e4\n  - e3\n  - nowhere\n', 'event'),
      'fiches/e4.md': sheet('e4', '', 'event'),
      'textes/t.md': text('t', 'date: yesterday\nlocation: ghost\nmood: dark\ntags: x\n'),
      'plan.yaml': 'items:\n  - text: t\n  - text: t\n  - text: gone\n  - section: s\n    title: 4\n',
    });
    const before = await p.problems();
    expect(before.filter((x) => x.fix === undefined)).toEqual([]);
    for (let round = 0; round < 60; round++) {
      const next = (await p.problems())[0];
      if (!next) break;
      await p.service.fixProblem(next, next.choices?.[0]?.value);
    }
    expect(await p.problems()).toEqual([]);
  });

  it('keeps the former content below the new header, and a copy of the file', async () => {
    const p = await open({ 'fiches/no-head.md': 'Just prose.\n' });
    await p.service.fixProblem(await p.find('unreadable-file'));
    expect(await p.read('fiches/no-head.md')).toBe('---\nid: new0\ntitle: no-head\n---\nJust prose.\n');
    expect(await p.read(`${REPAIR_BACKUP_DIR}/2026-01-02T03-04-05-000Z/fiches/no-head.md`)).toBe('Just prose.\n');
  });

  it('keeps the identifier on the file the author picked', async () => {
    const p = await open({ 'fiches/a.md': sheet('twin'), 'fiches/b.md': sheet('twin') });
    const problem = await p.find('duplicate-id');
    expect(problem.choices?.map((c) => c.params?.['path'])).toEqual(['fiches/a.md', 'fiches/b.md']);
    await p.service.fixProblem(problem, '1');
    expect(await p.read('fiches/a.md')).toContain('id: new0');
    expect(await p.read('fiches/b.md')).toContain('id: twin');
  });

  it('does nothing without a valid choice, or for a problem already solved', async () => {
    const p = await open({ 'fiches/a.md': sheet('twin'), 'fiches/b.md': sheet('twin') });
    const problem = await p.find('duplicate-id');
    expect(await p.service.fixProblem(problem)).toEqual({ filesRewritten: 0 });
    expect(await p.service.fixProblem(problem, '7')).toEqual({ filesRewritten: 0 });
    await p.service.fixProblem(problem, '0');
    expect(await p.service.fixProblem(problem, '0')).toEqual({ filesRewritten: 0 });
  });

  it('repairs without asking only what loses nothing', async () => {
    const p = await open({
      'fiches/no-id.md': '---\ntitle: x\n---\nbody\n',
      'fiches/a.md': sheet('a', 'links:\n  - to: b\n  - to: ghost\n'),
      'fiches/b.md': sheet('b', 'colour: red\n', 'place'),
    });
    await p.service.repair();
    expect(await p.read('fiches/no-id.md')).toContain('id: new');
    expect(await p.read('fiches/b.md')).toContain('- to: a');
    expect((await p.problems()).map((x) => x.kind).sort()).toEqual(['broken-link', 'unknown-field']);
  });

  it('fixes the listed problems at once, never a newer format nor a choice', async () => {
    const p = await open({
      'wyon.yaml': 'format: 99\ntitle: T\n',
      'fiches/a.md': sheet('a', 'links:\n  - to: ghost\n'),
      'fiches/b.md': sheet('b', 'colour: red\n', 'place'),
      'fiches/c.md': sheet('c', '', 'dragon'),
    });
    const all = await p.problems();
    expect(all.filter((x) => x.repairable).map((x) => x.kind).sort()).toEqual(['broken-link', 'unknown-field']);
    await p.service.repair(all.filter((x) => x.kind !== 'unknown-field'));
    expect((await p.problems()).map((x) => x.kind).sort()).toEqual(['format-newer', 'unknown-field', 'unknown-type']);
  });

  it('backs up the whole project before lowering a newer format', async () => {
    const p = await open({ 'wyon.yaml': 'format: 99\ntitle: T\n', 'fiches/a.md': sheet('a') });
    await p.service.fixProblem(await p.find('format-newer'));
    expect(await p.read('wyon.yaml')).toContain('format: 2');
    expect(await p.read(`${REPAIR_BACKUP_DIR}/2026-01-02T03-04-05-000Z/fiches/a.md`)).toBe(sheet('a'));
  });
});
