import { describe, expect, it } from 'vitest';
import { checkLoaded } from './consistency';
import { createMemoryStore } from './memory-store';
import { loadProject } from './loader';
import { ProjectService } from './project-service';

async function check(files: Record<string, string>) {
  const store = createMemoryStore({ 'wyon.yaml': 'format: 1\ntitle: T\n', ...files });
  return checkLoaded(await loadProject(store));
}
const kinds = (r: { problems: readonly { kind: string }[] }): string[] => r.problems.map((p) => p.kind).sort();
const sheet = (id: string, extra = '', type = 'idea'): string => `---\nid: ${id}\ntype: ${type}\ntitle: ${id}\n${extra}---\n`;
const text = (id: string, extra = ''): string => `---\nid: ${id}\ntitle: ${id}\n${extra}---\n`;

describe('consistency check (D55)', () => {
  it('finds nothing in a consistent project and counts the entities', async () => {
    const r = await check({
      'fiches/a.md': sheet('a', 'links:\n  - to: b\n'),
      'fiches/b.md': sheet('b', 'links:\n  - to: a\n'),
      'textes/t.md': text('t'),
      'plan.yaml': 'items:\n  - text: t\n',
      'inbox/n.md': '---\nid: n\ncreated: x\n---\nhi\n',
    });
    expect(r).toMatchObject({ sheets: 2, texts: 1, notes: 1, issues: [], unreadable: [], problems: [] });
  });

  it('reports link problems in both forms: raw issues (legacy shape) and problems', async () => {
    const r = await check({
      'fiches/a.md': sheet('a', 'links:\n  - to: b\n  - to: ghost\n  - to: a\n  - to: b\n'),
      'fiches/b.md': sheet('b'),
    });
    expect(r.issues.map((i) => i.kind).sort()).toEqual(['duplicate-link', 'missing-reverse', 'self-link', 'unknown-target']);
    expect(kinds(r)).toEqual(['broken-link', 'duplicate-link', 'missing-reverse', 'self-link']);
    const missing = r.problems.find((p) => p.kind === 'missing-reverse')!;
    expect(missing).toMatchObject({ severity: 'warning', path: 'fiches/a.md', entityId: 'a', related: ['b'], repairable: true });
    expect(r.problems.find((p) => p.kind === 'broken-link')).toMatchObject({ related: ['ghost'], fix: 'confirm', repairable: true });
  });

  it('names elements by their title in the message parameters, by identifier when there is none', async () => {
    const titled = (id: string, title: string, extra = ''): string => `---\nid: ${id}\ntype: idea\ntitle: ${title}\n${extra}---\n`;
    const r = await check({
      'fiches/a.md': titled('a', 'Marie', 'links:\n  - to: b\n  - to: ghost\n'),
      'fiches/b.md': titled('b', 'Paul'),
    });
    const params = (kind: string) => r.problems.find((p) => p.kind === kind)?.params;
    expect(params('missing-reverse')).toEqual({ to: 'Paul', from: 'Marie' });
    expect(params('broken-link')).toEqual({ to: 'ghost', subject: 'Marie' });
  });

  it('names the holders of a duplicated identifier by title, with the file when titles are alike', async () => {
    const titled = (title: string): string => `---\nid: a\ntype: idea\ntitle: ${title}\n---\n`;
    const names = async (first: string, second: string) =>
      (await check({ 'fiches/a.md': titled(first), 'fiches/b.md': titled(second) })).problems.find((p) => p.kind === 'duplicate-id')?.params?.['names'];
    expect(await names('Marie', 'Paul')).toBe('Marie, Paul');
    expect(await names('Marie', 'Marie')).toBe('Marie (fiches/a.md), Marie (fiches/b.md)');
  });

  it('reports unreadable files as errors but still reads the rest', async () => {
    const r = await check({ 'fiches/ok.md': sheet('ok'), 'fiches/bad.md': 'nothing', 'textes/bad.md': '---\ntitle: x\n---\n', 'inbox/bad.md': '---\nx: 1\n---\n' });
    expect(r.sheets).toBe(1);
    expect(r.problems.map((p) => [p.kind, p.severity, p.path]).sort()).toEqual([
      ['unreadable-file', 'error', 'fiches/bad.md'],
      ['unreadable-file', 'error', 'inbox/bad.md'],
      ['unreadable-file', 'error', 'textes/bad.md'],
    ]);
  });

  it('flags unknown fields, unknown types and bad value formats, per field', async () => {
    const r = await check({
      'fiches/a.md': sheet('a', 'colour: red\n', 'place'),
      'fiches/b.md': sheet('b', 'birthDate: 1950-13\nrole: [x]\n', 'character'),
      'fiches/c.md': sheet('c', 'speed: 9\n', 'spaceship'),
      'fiches/d.md': sheet('d', 'docType: novel\nmedia: nope\n', 'documentation'),
    });
    const by = (kind: string) => r.problems.filter((p) => p.kind === kind).map((p) => `${p.entityId}.${p.field}`).sort();
    expect(by('unknown-field')).toEqual(['a.colour']);
    expect(by('unknown-type')).toEqual(['c.type']);
    expect(by('invalid-value')).toEqual(['b.birthDate', 'b.role', 'd.docType', 'd.media']);
  });

  it('does not flag unknown keys of untyped pages (a page is free before it is a sheet)', async () => {
    expect(kinds(await check({ 'fiches/a.md': '---\nid: a\nwhatever: 1\n---\n' }))).toEqual([]);
  });

  it('flags references to sheets, texts and appearances that do not exist', async () => {
    const r = await check({
      'fiches/a.md': sheet('a', 'parent: ghost\nappearances:\n  - text: nope\n', 'place'),
      'fiches/o.md': sheet('o', 'members: [a, zzz]\n', 'organization'),
      'textes/t.md': text('t', 'location: gone\ncharacters: [a, missing]\n'),
    });
    expect(r.problems.filter((p) => p.kind === 'broken-reference').map((p) => `${p.entityId}.${p.field}>${p.related![0]}`).sort()).toEqual([
      'a.appearances>nope', 'a.parent>ghost', 'o.members>zzz', 't.characters>missing', 't.location>gone',
    ]);
  });

  it('flags duplicated identifiers across sheets, texts and sections as errors', async () => {
    const r = await check({ 'fiches/a.md': sheet('x'), 'fiches/b.md': sheet('x'), 'textes/t.md': text('x'), 'plan.yaml': 'items:\n  - section: x\n    title: S\n' });
    const dup = r.problems.filter((p) => p.kind === 'duplicate-id');
    expect(dup).toHaveLength(1);
    expect(dup[0]).toMatchObject({ severity: 'error', entityId: 'x' });
  });

  it('checks the plan: unknown texts and nodes listed twice', async () => {
    const r = await check({ 'textes/t.md': text('t'), 'plan.yaml': 'items:\n  - text: t\n  - text: t\n  - text: ghost\n' });
    expect(kinds(r)).toEqual(['plan-duplicate-node', 'plan-unknown-text']);
  });

  it('does not mind a text outside the plan, nor a plan that is missing', async () => {
    expect(kinds(await check({ 'textes/t.md': text('t') }))).toEqual([]);
  });

  it('flags order problems: cycles, date contradictions, one-sided relations, unknown and self references', async () => {
    const r = await check({
      'textes/a.md': text('a', 'before: [b]\n'),
      'textes/b.md': text('b', 'before: [c]\nafter: [a]\n'),
      'textes/c.md': text('c', 'before: [a]\nafter: [b]\n'),
      'textes/d.md': text('d', 'date: 2000\nbefore: [e]\n'),
      'textes/e.md': text('e', 'date: 1900\nafter: [d]\n'),
      'textes/f.md': text('f', 'after: [ghost, f]\n'),
    });
    expect(kinds(r)).toEqual(['broken-reference', 'order-conflict', 'order-conflict', 'order-missing-reverse', 'order-self-reference']);
    expect(r.problems.find((p) => p.kind === 'order-missing-reverse')).toMatchObject({ repairable: true });
  });

  it('flags a malformed text date once, as a value problem', async () => {
    const r = await check({ 'textes/a.md': text('a', 'date: soon\n') });
    expect(r.problems.map((p) => [p.kind, p.field])).toEqual([['invalid-value', 'date']]);
  });

  it('flags unknown text header keys but keeps them readable', async () => {
    const r = await check({ 'textes/a.md': text('a', 'words-goal: 500\n') });
    expect(r.problems.map((p) => [p.kind, p.field])).toEqual([['unknown-field', 'words-goal']]);
  });

  it('reports header values that could not be read as expected', async () => {
    const r = await check({ 'fiches/a.md': '---\nid: a\ntags: oops\n---\n', 'wyon.yaml': 'title: [x]\nformat: 9\n' });
    expect(kinds(r)).toEqual(['format-newer', 'invalid-value', 'invalid-value']);
  });

  it('applies event dates and relations across sheets and texts', async () => {
    const r = await check({
      'fiches/e.md': sheet('e', 'date: 1950\nafter: [t]\n', 'event'),
      'textes/t.md': text('t', 'date: 1960\nbefore: [e]\n'),
    });
    expect(kinds(r)).toEqual(['order-conflict']);
  });

  it('never throws on hostile content', async () => {
    const r = await check({
      'fiches/a.md': '---\nid: a\ntype: event\nafter: 3\nbefore: [1, 2]\ndate: [x]\nlinks: 5\nappearances: x\n---\n',
      'textes/t.md': '---\nid: t\nafter: {a: b}\ndate: {}\ncharacters: 7\n---\n',
      'plan.yaml': '- not\n- a mapping\n',
    });
    expect(r.problems.length).toBeGreaterThan(0);
  });

  it('is exposed by the service, reads only and never writes', async () => {
    const store = createMemoryStore({ 'wyon.yaml': 'title: T\n', 'fiches/a.md': sheet('a', 'links:\n  - to: ghost\n') });
    const { service } = await ProjectService.open(store);
    store.writes.length = 0;
    expect((await service.check()).problems.map((p) => p.kind)).toEqual(['broken-link']);
    expect(store.writes).toEqual([]);
  });
});

describe('repair (jamais de suppression silencieuse)', () => {
  it('adds the missing side of links and order relations and deletes nothing', async () => {
    const store = createMemoryStore({
      'wyon.yaml': 'title: T\n',
      'fiches/a.md': sheet('a', 'links:\n  - to: b\n    label: knows\n  - to: ghost\n'),
      'fiches/b.md': sheet('b'),
      'textes/x.md': text('x', 'before: [y, ghost]\n'),
      'textes/y.md': text('y'),
    });
    const { service } = await ProjectService.open(store);
    expect(await service.repair()).toEqual({ filesRewritten: 2 });
    expect((await service.getSheet('b')).links).toEqual([{ to: 'a' }]);
    expect((await service.getSheet('a')).links).toEqual([{ to: 'b', label: 'knows' }, { to: 'ghost' }]);
    expect((await service.getText('y')).after).toEqual(['x']);
    expect((await service.getText('x')).before).toEqual(['y', 'ghost']);
    expect((await service.check()).problems.map((p) => p.kind).sort()).toEqual(['broken-link', 'broken-reference']);
  });
});
