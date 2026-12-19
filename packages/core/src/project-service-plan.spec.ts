import { describe, expect, it } from 'vitest';
import { newProject, reopen } from '../test/support';
import { createMemoryStore } from './memory-store';
import { ProjectService } from './project-service';
import type { PlanViewNode } from './ops';

const shape = (nodes: readonly PlanViewNode[]): unknown[] =>
  nodes.map((n) => (n.kind === 'section' ? { [n.title]: shape(n.children) } : n.title));

describe('plan: sections and texts', () => {
  it('creates nested sections and texts in order, at the end by default', async () => {
    const { service, store } = await newProject();
    const part = await service.createSection({ title: 'Part one', label: 'part', notes: 'n' });
    const chapter = await service.createSection({ title: 'Chapter', parentId: part.id });
    await service.createText({ title: 'Scene A', parentId: chapter.id, label: 'scene' });
    await service.createText({ title: 'Scene B', parentId: chapter.id });
    await service.createText({ title: 'Poem' });
    expect(shape((await service.getPlan()).items)).toEqual([{ 'Part one': [{ Chapter: ['Scene A', 'Scene B'] }] }, 'Poem']);
    expect(store.files.get('plan.yaml')).toContain('section: p1');
    expect(store.files.get('textes/scene-a.md')).toBe('---\nid: p3\ntitle: Scene A\nlabel: scene\n---\n');
  });

  it('inserts at an index and reorders by drag and drop (movePlanNode)', async () => {
    const { service } = await newProject();
    const s = await service.createSection({ title: 'S' });
    const [a, b, c] = [await service.createText({ title: 'A', parentId: s.id }), await service.createText({ title: 'B', parentId: s.id }), await service.createText({ title: 'C', parentId: s.id, index: 0 })];
    expect(shape((await service.getPlan()).items)).toEqual([{ S: ['C', 'A', 'B'] }]);
    await service.movePlanNode(b.id, { parentId: s.id, index: 0 });
    expect(shape((await service.getPlan()).items)).toEqual([{ S: ['B', 'C', 'A'] }]);
    await service.movePlanNode(a.id, { parentId: null });
    expect(shape((await service.getPlan()).items)).toEqual([{ S: ['B', 'C'] }, 'A']);
    await service.movePlanNode(s.id, { index: 1 });
    expect(shape((await service.getPlan()).items)).toEqual(['A', { S: ['B', 'C'] }]);
    expect(c.title).toBe('C');
  });

  it('refuses invalid moves with codes and writes nothing', async () => {
    const { service, store } = await newProject();
    const outer = await service.createSection({ title: 'Outer' });
    const inner = await service.createSection({ title: 'Inner', parentId: outer.id });
    const before = store.files.get('plan.yaml');
    await expect(service.movePlanNode(outer.id, { parentId: inner.id })).rejects.toMatchObject({ code: 'invalid' });
    await expect(service.movePlanNode(inner.id, { parentId: 'nope' })).rejects.toMatchObject({ code: 'not-found' });
    await expect(service.movePlanNode('nope', {})).rejects.toMatchObject({ code: 'not-found' });
    await expect(service.createText({ title: 'x', parentId: 'nope' })).rejects.toMatchObject({ code: 'not-found' });
    expect(store.files.get('plan.yaml')).toBe(before);
    expect([...store.files.keys()].filter((p) => p.startsWith('textes/'))).toEqual([]);
  });

  it('updates a section (null clears) and keeps its children', async () => {
    const { service } = await newProject();
    const s = await service.createSection({ title: 'S', label: 'part', summary: 'x' });
    await service.createText({ title: 'T', parentId: s.id });
    const updated = await service.updateSection(s.id, { title: ' Renamed ', label: null, notes: 'remember' });
    expect(updated).toMatchObject({ title: 'Renamed', notes: 'remember', summary: 'x' });
    expect(updated.label).toBeUndefined();
    expect(shape((await service.getPlan()).items)).toEqual([{ Renamed: ['T'] }]);
    await expect(service.updateSection('nope', {})).rejects.toMatchObject({ code: 'not-found' });
  });

  it('deleting a section lifts its children by default, nothing written is lost', async () => {
    const { service } = await newProject();
    const s = await service.createSection({ title: 'S' });
    await service.createText({ title: 'T1', parentId: s.id });
    await service.createText({ title: 'T2', parentId: s.id });
    await service.deleteSection(s.id);
    expect(shape((await service.getPlan()).items)).toEqual(['T1', 'T2']);
    expect(await service.listTexts()).toHaveLength(2);
  });

  it('cascade deletion also removes the texts, their versions and their references', async () => {
    const { service, store } = await newProject();
    const s = await service.createSection({ title: 'S' });
    const t = await service.createText({ title: 'T1', parentId: s.id });
    const keep = await service.createText({ title: 'Keep' });
    const sheet = await service.createSheet({ type: 'character', title: 'Marie', appearances: [{ text: t.id, planned: true }, { text: keep.id }] });
    store.files.set(`textes/.versions/${t.id}/2026-12-15T10-00-00.md`, 'old');
    await service.deleteSection(s.id, 'cascade');
    expect(shape((await service.getPlan()).items)).toEqual(['Keep']);
    expect([...store.files.keys()].filter((p) => p.includes(t.id))).toEqual([]);
    expect((await service.getSheet(sheet.id)).appearances).toEqual([{ text: keep.id }]);
    // @ts-expect-error runtime guard
    await expect(service.deleteSection('nope', 'weird')).rejects.toMatchObject({ code: 'not-found' });
  });

  it('rejects an unknown deletion mode', async () => {
    const { service } = await newProject();
    const s = await service.createSection({ title: 'S' });
    // @ts-expect-error runtime guard
    await expect(service.deleteSection(s.id, 'weird')).rejects.toMatchObject({ code: 'invalid' });
  });
});

describe('texts', () => {
  it('a text can exist outside the plan, then be placed and detached', async () => {
    const { service } = await newProject();
    const t = await service.createText({ title: 'Loose', attach: false });
    let plan = await service.getPlan();
    expect(plan.items).toEqual([]);
    expect(plan.unplaced).toMatchObject([{ id: t.id, title: 'Loose', placed: false }]);
    await service.movePlanNode(t.id, { parentId: null });
    plan = await service.getPlan();
    expect(shape(plan.items)).toEqual(['Loose']);
    expect(plan.unplaced).toEqual([]);
    expect((await service.listTexts())[0].placed).toBe(true);
    await service.detachText(t.id);
    expect((await service.listTexts())[0].placed).toBe(false);
    await expect(service.detachText(t.id)).rejects.toMatchObject({ code: 'not-found' });
    await expect(service.movePlanNode('nope', {})).rejects.toMatchObject({ code: 'not-found' });
  });

  it('saveText writes the prose only and writes nothing when unchanged', async () => {
    const { service, store } = await newProject();
    const t = await service.createText({ title: 'Chapter', status: 'draft' });
    store.writes.length = 0;
    expect(await service.saveText(t.id, 'Once upon a time.\r\n\r\n')).toEqual({ changed: true });
    expect(store.files.get('textes/chapter.md')).toBe('---\nid: p1\ntitle: Chapter\nstatus: draft\n---\nOnce upon a time.\n');
    expect(await service.saveText(t.id, 'Once upon a time.\n')).toEqual({ changed: false });
    // the text, then the writing log of the day (progress.md); the unchanged save wrote neither
    expect(store.writes).toEqual(['textes/chapter.md', 'progress.yaml']);
    expect((await service.getText(t.id)).body).toBe('Once upon a time.\n');
    await expect(service.saveText('nope', 'x')).rejects.toMatchObject({ code: 'not-found' });
  });

  it('saving the prose keeps unknown header keys', async () => {
    const store = createMemoryStore({ 'wyon.yaml': 'title: T\n', 'textes/a.md': '---\nid: a\ntitle: A\nwords-goal: 500\ncomment-state:\n  c1: done\n---\nOld\n' });
    const { service } = await ProjectService.open(store);
    await service.saveText('a', 'New');
    expect(store.files.get('textes/a.md')).toBe('---\nid: a\ntitle: A\nwords-goal: 500\ncomment-state:\n  c1: done\n---\nNew\n');
  });

  it('updates the header: label, status, objective, stakes, tags, date, location, characters', async () => {
    const { service } = await newProject();
    const place = await service.createSheet({ type: 'place', title: 'Paris' });
    const marie = await service.createSheet({ type: 'character', title: 'Marie' });
    const t = await service.createText({ title: 'T' });
    const updated = await service.updateText(t.id, {
      label: 'scene',
      status: 'draft',
      summary: 'S',
      objective: 'O',
      stakes: 'K',
      tags: ['a'],
      date: '1950-03',
      location: place.id,
      characters: [marie.id, marie.id],
    });
    expect(updated).toMatchObject({ label: 'scene', status: 'draft', summary: 'S', objective: 'O', stakes: 'K', tags: ['a'], date: '1950-03', location: place.id, characters: [marie.id] });
    const cleared = await service.updateText(t.id, { label: null, date: null, location: null, characters: [] });
    expect(cleared.label).toBeUndefined();
    expect(cleared.date).toBeUndefined();
    expect(cleared.location).toBeUndefined();
    expect(cleared.characters).toEqual([]);
  });

  it('refuses bad dates and references to missing sheets (strict writing)', async () => {
    const { service } = await newProject();
    const t = await service.createText({ title: 'T' });
    await expect(service.updateText(t.id, { date: 'yesterday' })).rejects.toThrow(/date/);
    await expect(service.updateText(t.id, { location: 'nope' })).rejects.toThrow(/no sheet nope/);
    await expect(service.updateText(t.id, { characters: ['nope'] })).rejects.toThrow(/no sheet nope/);
    await expect(service.updateText('nope', {})).rejects.toMatchObject({ code: 'not-found' });
    expect((await service.getText(t.id)).date).toBeUndefined();
  });

  it('deleting a text removes file, plan entry, versions and every reference', async () => {
    const { service, store } = await newProject();
    const a = await service.createText({ title: 'A' });
    const b = await service.createText({ title: 'B' });
    await service.setOrderRelation(a.id, 'before', b.id);
    store.files.set(`textes/.versions/${a.id}/v1.md`, 'x');
    await service.deleteText(a.id);
    expect(shape((await service.getPlan()).items)).toEqual(['B']);
    expect([...store.files.keys()].some((p) => p.includes(a.id) || p === 'textes/a.md')).toBe(false);
    expect((await service.getText(b.id)).after).toEqual([]);
    expect((await service.check()).problems).toEqual([]);
    await expect(service.deleteText(a.id)).rejects.toMatchObject({ code: 'not-found' });
  });

  it('keeps the plan and the texts consistent when a text file is written before the plan entry', async () => {
    const { service, store } = await newProject();
    store.failWritesWhen((p) => p === 'plan.yaml');
    await expect(service.createText({ title: 'T' })).rejects.toThrow(/write failed/);
    store.failWritesWhen(null);
    const report = await service.check();
    expect(report.problems).toEqual([]);
    expect((await service.getPlan()).unplaced).toHaveLength(1);
  });

  it('survives the plan naming a text whose file is missing: shown as missing, reported', async () => {
    const store = createMemoryStore({ 'wyon.yaml': 'title: T\n', 'plan.yaml': 'items:\n  - text: ghost\n' });
    const { service, report } = await ProjectService.open(store);
    expect(report.problems.map((p) => p.kind)).toEqual(['plan-unknown-text']);
    expect((await service.getPlan()).items).toEqual([{ kind: 'text', id: 'ghost', title: '', missing: true }]);
  });

  it('gives different identifiers to sheets, texts and sections even with a stuck generator', async () => {
    const store = createMemoryStore();
    const ids = ['x', 'x', 'x', 'y', 'y', 'z'];
    let n = 0;
    const service = await ProjectService.create(store, { title: 'T' }, { newId: () => ids[Math.min(n++, ids.length - 1)] });
    const sheet = await service.createSheet({ type: 'idea' });
    const section = await service.createSection({ title: 'S' });
    const text = await service.createText({ title: 'T' });
    expect(new Set([sheet.id, section.id, text.id]).size).toBe(3);
  });

  it('survives a reopen: everything is on disk, in the files', async () => {
    const { service, store } = await newProject();
    const s = await service.createSection({ title: 'S' });
    const t = await service.createText({ title: 'T', parentId: s.id, body: 'Prose' });
    const { service: again, report } = await reopen(store);
    expect(report.problems).toEqual([]);
    expect(shape((await again.getPlan()).items)).toEqual([{ S: ['T'] }]);
    expect((await again.getText(t.id)).body).toBe('Prose\n');
  });
});

describe('chronological order (T17)', () => {
  async function three() {
    const ctx = await newProject();
    const a = await ctx.service.createText({ title: 'A' });
    const b = await ctx.service.createText({ title: 'B' });
    const c = await ctx.service.createText({ title: 'C' });
    return { ...ctx, a: a.id, b: b.id, c: c.id };
  }
  const titles = async (service: ProjectService): Promise<string[][]> => (await service.getTimeline()).columns.map((col) => col.map((i) => i.title));

  it('writes a relation in both entities and computes the columns', async () => {
    const { service, a, b } = await three();
    await service.setOrderRelation(a, 'before', b);
    expect((await service.getText(a)).before).toEqual([b]);
    expect((await service.getText(b)).after).toEqual([a]);
    expect(await titles(service)).toEqual([['A'], ['B']]);
    expect((await service.getTimeline()).undated.map((i) => i.title)).toEqual(['C']);
    expect((await service.check()).problems).toEqual([]);
  });

  it('is independent from the narrative order of the plan (two orders, D33)', async () => {
    const { service, a, b } = await three();
    await service.setOrderRelation(b, 'before', a);
    expect((await service.getPlan()).items.map((n) => n.title)).toEqual(['A', 'B', 'C']);
    expect((await service.getTimeline()).columns[0].map((i) => i.title)).toContain('B');
  });

  it('works between texts and event sheets, written in the sheet field', async () => {
    const { service, store, a } = await three();
    const fire = await service.createSheet({ type: 'event', title: 'Fire', fields: { date: '1950' } });
    await service.setOrderRelation(a, 'after', fire.id);
    expect((await service.getSheet(fire.id)).fields['before']).toEqual([a]);
    expect(store.files.get('fiches/fire.md')).toContain('before:\n  - ' + a);
    const view = await service.getTimeline();
    expect(view.columns[0][0]).toMatchObject({ title: 'Fire', kind: 'sheet', date: '1950' });
    expect((await service.check()).problems).toEqual([]);
  });

  it('places an element between two others (drop gesture) and replaces its old relations', async () => {
    const { service, a, b, c } = await three();
    await service.setOrderRelation(a, 'before', c);
    await service.setOrderRelation(c, 'before', b);
    await service.placeInChronology(b, a, c);
    expect(await titles(service)).toEqual([['A'], ['B'], ['C']]);
    expect((await service.getText(c)).before).toEqual([]);
    await service.placeInChronology(b, null, a);
    expect(await titles(service)).toEqual([['B'], ['A'], ['C']]);
    expect((await service.getText(b)).after).toEqual([]);
    expect((await service.getText(b)).before).toEqual([a]);
  });

  it('same-time puts elements in one column, and relations can be cleared on both sides', async () => {
    const { service, a, b } = await three();
    await service.setOrderRelation(a, 'same-time', b);
    const columns = (await service.getTimeline()).columns.map((col) => col.map((i) => i.id));
    expect(columns).toHaveLength(1);
    expect(columns[0].sort()).toEqual([a, b]);
    expect((await service.getTimeline()).undated.map((i) => i.id)).toEqual(['p3']);
    await service.clearOrderRelations(a);
    expect((await service.getText(b)).sameTime).toEqual([]);
    expect((await service.getText(a)).sameTime).toEqual([]);
  });

  it('refuses unknown, self and non-orderable elements', async () => {
    const { service, a } = await three();
    const marie = await service.createSheet({ type: 'character', title: 'Marie' });
    await expect(service.setOrderRelation(a, 'before', a)).rejects.toMatchObject({ code: 'invalid' });
    await expect(service.setOrderRelation(a, 'before', 'nope')).rejects.toMatchObject({ code: 'not-found' });
    await expect(service.setOrderRelation(a, 'before', marie.id)).rejects.toMatchObject({ code: 'not-found' });
    // @ts-expect-error runtime guard
    await expect(service.setOrderRelation(a, 'sideways', marie.id)).rejects.toMatchObject({ code: 'invalid' });
    await expect(service.placeInChronology(a, a, null)).rejects.toMatchObject({ code: 'invalid' });
    await expect(service.clearOrderRelations('nope')).rejects.toMatchObject({ code: 'not-found' });
  });

  it('a contradiction made by hand is reported, not blocked, and the interface cannot create one', async () => {
    const { service, a, b } = await three();
    await service.setOrderRelation(a, 'before', b);
    await service.updateText(a, { date: '2000' });
    await service.updateText(b, { date: '1900' });
    const kinds = (await service.check()).problems.map((p) => p.kind);
    expect(kinds).toContain('order-conflict');
    const view = await service.getTimeline();
    expect(view.issues.map((i) => i.kind)).toContain('date-contradiction');
    expect(view.columns.flat()).toHaveLength(2);
    expect(view.undated).toHaveLength(1);
  });
});
