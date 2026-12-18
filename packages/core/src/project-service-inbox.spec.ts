import { describe, expect, it } from 'vitest';
import { newProject, reopen } from '../test/support';

/** Notes waiting in `inbox/` (the trash folder is not counted). */
const inboxNotes = (store: { files: Map<string, string> }): string[] =>
  [...store.files.keys()].filter((f) => f.startsWith('inbox/') && f.endsWith('.md') && !f.startsWith('inbox/.trash/'));

describe('quick capture buffer', () => {
  it('captures a blank note in one gesture, without title or category', async () => {
    const { service, store } = await newProject();
    const note = await service.captureNote();
    expect(note).toMatchObject({ id: 'p1', created: '2026-12-15T10:00:00.000Z', body: '' });
    expect(store.files.get('inbox/p1.md')).toBe('---\nid: p1\ncreated: 2026-12-15T10:00:00.000Z\n---\n');
    expect(inboxNotes(store)).toEqual(['inbox/p1.md']);
  });

  it('saves continuously and writes nothing when the text did not change', async () => {
    const { service, store } = await newProject();
    const note = await service.captureNote();
    await service.updateNote(note.id, 'An idea');
    store.writes.length = 0;
    await service.updateNote(note.id, 'An idea');
    expect(store.writes).toEqual([]);
    expect((await service.getNote(note.id)).body).toBe('An idea\n');
    await expect(service.updateNote('nope', 'x')).rejects.toMatchObject({ code: 'not-found' });
    await expect(service.getNote('nope')).rejects.toMatchObject({ code: 'not-found' });
  });

  it('never gives a new note the id of a note left in the trash folder', async () => {
    const { service, store } = await newProject();
    store.files.set('inbox/.trash/p1.md', '---\nid: p1\ncreated: 2026-12-15T09:00:00.000Z\ndeleted: 2026-12-15T09:30:00.000Z\n---\nOld\n');
    const note = await service.captureNote('New');
    expect(note.id).not.toBe('p1');
    expect((await service.check()).problems).toEqual([]);
  });
});

describe('classifying a note (D17, D92)', () => {
  it('cuts the title of a sheet at the word holding the 20th character and keeps the whole text as notes', async () => {
    const { service } = await newProject();
    const text = 'un super perso qui fait des trucs trop bien !';
    const note = await service.captureNote(text);
    const result = await service.classifyNote(note.id, { kind: 'sheet', type: 'character' });
    expect(await service.getSheet(result.id)).toMatchObject({ title: 'un super perso qui fait', body: `${text}\n` });
  });

  it('a text keeps taking its first line as the title and the rest as its prose', async () => {
    const { service } = await newProject();
    const note = await service.captureNote('A long first line that is well over twenty characters\nThen the prose.');
    const result = await service.classifyNote(note.id, { kind: 'text' });
    const item = (await service.getPlan()).items.find((i) => i.kind === 'text' && i.id === result.id);
    expect(item).toMatchObject({ title: 'A long first line that is well over twenty characters' });
  });

  it('turns a note into a new sheet: everything typed is kept as the notes, a short title comes from the first words, the note is gone', async () => {
    const { service, store } = await newProject();
    const note = await service.captureNote('Captain Vane\nOne eye, a red scarf.\n\nAfraid of water.');
    const result = await service.classifyNote(note.id, { kind: 'sheet', type: 'character' });
    expect(result).toEqual({ kind: 'sheet', id: 'p2' });
    expect(store.files.has(`inbox/${note.id}.md`)).toBe(false);
    expect(await service.getSheet(result.id)).toMatchObject({ type: 'character', title: 'Captain Vane', body: 'Captain Vane\nOne eye, a red scarf.\n\nAfraid of water.\n', fields: {} });
    expect(inboxNotes(store)).toEqual([]);
  });

  it('turns a note into a new text placed in a section of the plan', async () => {
    const { service } = await newProject();
    const section = await service.createSection({ title: 'Part' });
    await service.createText({ title: 'Existing', parentId: section.id });
    const note = await service.captureNote('A scene\nThe rain falls.');
    const result = await service.classifyNote(note.id, { kind: 'text', parentId: section.id, index: 0 });
    expect(result.kind).toBe('text');
    expect((await service.getPlan()).items[0]).toMatchObject({ children: [{ title: 'A scene' }, { title: 'Existing' }] });
    expect((await service.getText(result.id)).body).toBe('The rain falls.\n');
  });

  it('uses an explicit title and then keeps the whole text as the body', async () => {
    const { service } = await newProject();
    const note = await service.captureNote('Just words');
    const result = await service.classifyNote(note.id, { kind: 'sheet', type: 'idea', title: 'My idea' });
    expect(await service.getSheet(result.id)).toMatchObject({ title: 'My idea', body: 'Just words\n' });
  });

  it('refuses an empty note or a bad target, and keeps the note', async () => {
    const { service, store } = await newProject();
    const empty = await service.captureNote();
    const note = await service.captureNote('hello');
    await expect(service.classifyNote(empty.id, { kind: 'sheet', type: 'idea' })).rejects.toMatchObject({ code: 'invalid' });
    // @ts-expect-error runtime guard
    await expect(service.classifyNote(note.id, { kind: 'sheet', type: 'spaceship' })).rejects.toMatchObject({ code: 'invalid' });
    // @ts-expect-error runtime guard
    await expect(service.classifyNote(note.id, { kind: 'nope' })).rejects.toMatchObject({ code: 'invalid' });
    await expect(service.classifyNote(note.id, { kind: 'text', parentId: 'nope' })).rejects.toMatchObject({ code: 'not-found' });
    await expect(service.classifyNote('nope', { kind: 'sheet', type: 'idea' })).rejects.toMatchObject({ code: 'not-found' });
    expect(inboxNotes(store)).toHaveLength(2);
    expect(await service.listSheets()).toEqual([]);
  });

  it('loses nothing if writing the element fails: the note is still there', async () => {
    const { service, store } = await newProject();
    const note = await service.captureNote('Precious idea');
    store.failWritesWhen((p) => p.startsWith('fiches/'));
    await expect(service.classifyNote(note.id, { kind: 'sheet', type: 'idea' })).rejects.toThrow(/write failed/);
    store.failWritesWhen(null);
    expect((await service.getNote(note.id)).body).toBe('Precious idea\n');
    expect((await reopen(store)).report.problems).toEqual([]);
  });
});

describe('adopting the notes left in the inbox when a project opens', () => {
  it('turns each note into an idea sheet, oldest first, and reports how many', async () => {
    const { service, store } = await newProject();
    await service.captureNote('First thought\nAbout a lighthouse.');
    await service.captureNote('Second thought');
    const reopened = await reopen(store);
    expect(reopened.adopted).toBe(2);
    expect(reopened.report.problems).toEqual([]);
    const sheets = await reopened.service.listSheets();
    expect(sheets.map((s) => [s.type, s.title]).sort()).toEqual([
      ['idea', 'First thought'],
      ['idea', 'Second thought'],
    ]);
    expect((await reopened.service.getSheet(sheets.find((s) => s.title === 'First thought')!.id)).body).toBe('First thought\nAbout a lighthouse.\n');
    expect(inboxNotes(store)).toEqual([]);
  });

  it('removes an empty note without creating a sheet', async () => {
    const { service, store } = await newProject();
    await service.captureNote();
    await service.captureNote('   \n');
    const reopened = await reopen(store);
    expect(reopened.adopted).toBeUndefined();
    expect(await reopened.service.listSheets()).toEqual([]);
    expect(inboxNotes(store)).toEqual([]);
  });

  it('does nothing when the inbox is empty, and a second opening finds nothing to adopt', async () => {
    const { service, store } = await newProject();
    expect((await reopen(store)).adopted).toBeUndefined();
    await service.captureNote('Once only');
    expect((await reopen(store)).adopted).toBe(1);
    const again = await reopen(store);
    expect(again.adopted).toBeUndefined();
    expect(await again.service.listSheets()).toHaveLength(1);
  });

  it('leaves the trash and an unreadable inbox file alone', async () => {
    const { store } = await newProject();
    store.files.set('inbox/.trash/old1.md', '---\nid: old1\ncreated: 2026-12-14T10:00:00.000Z\ndeleted: 2026-12-14T11:00:00.000Z\n---\nThrown away\n');
    store.files.set('inbox/broken.md', 'no front matter at all');
    const reopened = await reopen(store);
    expect(reopened.adopted).toBeUndefined();
    expect(await reopened.service.listSheets()).toEqual([]);
    expect(store.files.get('inbox/.trash/old1.md')).toContain('Thrown away');
    expect(store.files.get('inbox/broken.md')).toBe('no front matter at all');
  });

  it('adopts notes added by hand while the app was closed (an AI dropping a file)', async () => {
    const { store } = await newProject();
    store.files.set('inbox/ai01.md', '---\nid: ai01\ncreated: 2026-12-16T08:00:00.000Z\n---\nAn idea from an AI\n');
    const reopened = await reopen(store);
    expect(reopened.adopted).toBe(1);
    expect((await reopened.service.listSheets())[0]).toMatchObject({ type: 'idea', title: 'An idea from an AI' });
    expect(store.files.has('inbox/ai01.md')).toBe(false);
  });
});
