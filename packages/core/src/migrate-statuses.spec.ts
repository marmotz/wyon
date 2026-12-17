import { describe, expect, it } from 'vitest';
import { createMemoryStore } from './memory-store';
import { migrateProject } from './migrations';
import { parseMeta, projectStatuses } from './meta';

const old = (files: Record<string, string> = {}) =>
  createMemoryStore({ 'wyon.yaml': 'format: 1\ntitle: T\nlanguage: fr\nsync: later\n', ...files });
const sheet = (id: string, status?: string) => `---\nid: ${id}\ntype: idea\n${status === undefined ? '' : `status: ${status}\n`}---\n`;
const text = (id: string, status?: string) => `---\nid: ${id}\n${status === undefined ? '' : `status: ${status}\n`}---\n`;

describe('migration format 1 to 2 (statuses)', () => {
  it('takes the custom statuses carried by texts and sheets, with names and colours', async () => {
    const store = old({
      'fiches/a.md': sheet('a', 'review'),
      'textes/t.md': text('t', 'draft'),
      'textes/u.md': text('u', 'done'),
    });
    const app = { statuses: [{ id: 'todo' }, { id: 'done' }, { id: 'review', name: 'In review' }] };
    const result = await migrateProject(store, app);
    expect(result).toMatchObject({ migrated: true, from: 1, to: 2 });
    const meta = parseMeta(store.files.get('wyon.yaml')!)!;
    expect(meta.format).toBe(2);
    expect(meta.extra).toEqual({ sync: 'later' });
    expect(projectStatuses(meta)).toEqual([
      { id: 'todo', color: 'orange' },
      { id: 'done', color: 'green' },
      { id: 'review', name: 'In review', color: 'blue' },
      { id: 'draft', name: 'draft', color: 'red' },
    ]);
  });

  it('gives the defaults to an old project without statuses', async () => {
    const store = old({ 'fiches/a.md': sheet('a'), 'textes/t.md': text('t') });
    await migrateProject(store, { statuses: [] });
    const meta = parseMeta(store.files.get('wyon.yaml')!)!;
    expect(meta.format).toBe(2);
    expect(projectStatuses(meta)).toEqual([
      { id: 'todo', color: 'orange' },
      { id: 'done', color: 'green' },
    ]);
  });

  it('keeps the name the app gave to a default status', async () => {
    const store = old();
    await migrateProject(store, { statuses: [{ id: 'todo', name: 'A faire' }] });
    expect(projectStatuses(parseMeta(store.files.get('wyon.yaml')!)!)[0]).toEqual({ id: 'todo', name: 'A faire', color: 'orange' });
  });

  it('does not touch a project already in format 2', async () => {
    const source = 'format: 2\ntitle: T\nlanguage: fr\nstatuses:\n  - id: wip\n    color: teal\n';
    const store = createMemoryStore({ 'wyon.yaml': source, 'fiches/a.md': sheet('a', 'other') });
    const result = await migrateProject(store, { statuses: [] });
    expect(result.migrated).toBe(false);
    expect(store.files.get('wyon.yaml')).toBe(source);
    expect(store.writes).toEqual([]);
  });

  it('is replayable: statuses already written are kept, only missing ones are added', async () => {
    const store = old({ 'textes/t.md': text('t', 'draft') });
    store.files.set('wyon.yaml', 'format: 1\ntitle: T\nlanguage: fr\nstatuses:\n  - id: todo\n    color: purple\n');
    await migrateProject(store, { statuses: [] });
    expect(projectStatuses(parseMeta(store.files.get('wyon.yaml')!)!)).toEqual([
      { id: 'todo', color: 'purple' },
      { id: 'done', color: 'green' },
      { id: 'draft', name: 'draft', color: 'orange' },
    ]);
  });
});
