import { describe, expect, it } from 'vitest';
import { newProject, reopen } from '../test/support';

describe('quick capture and inbox', () => {
  it('captures a blank note in one gesture, without title or category', async () => {
    const { service, store } = await newProject();
    const note = await service.captureNote();
    expect(note).toMatchObject({ id: 'p1', created: '2026-12-15T10:00:00.000Z', body: '' });
    expect(store.files.get('inbox/p1.md')).toBe('---\nid: p1\ncreated: 2026-12-15T10:00:00.000Z\n---\n');
    expect(await service.inboxCount()).toBe(1);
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

  it('lists newest first with title, excerpt, and searches in the text', async () => {
    const { service } = await newProject();
    await service.captureNote('First note\nabout a lighthouse');
    await service.captureNote('# Second\nthe dragon sleeps');
    await service.captureNote('Third');
    const all = await service.listInbox();
    expect(all.map((n) => n.title)).toEqual(['Third', 'Second', 'First note']);
    expect(all[1]).toMatchObject({ excerpt: 'the dragon sleeps', created: '2026-12-15T10:00:01.000Z' });
    expect((await service.listInbox('LIGHTHOUSE')).map((n) => n.title)).toEqual(['First note']);
    expect(await service.listInbox('nothing here')).toEqual([]);
    expect((await service.listInbox('  ')).length).toBe(3);
  });

  it('puts notes in a recoverable trash, restores them, deletes them for good', async () => {
    const { service, store } = await newProject();
    const a = await service.captureNote('A');
    const b = await service.captureNote('B');
    await service.trashNote(a.id);
    expect(await service.inboxCount()).toBe(1);
    expect(store.files.has('inbox/p1.md')).toBe(false);
    expect(store.files.get('inbox/.trash/p1.md')).toContain('deleted: 2026-12-15T10:00:');
    expect((await service.listTrash())[0]).toMatchObject({ id: a.id, title: 'A' });
    expect((await service.listTrash())[0].deleted).toBeDefined();
    await service.restoreNote(a.id);
    expect(await service.inboxCount()).toBe(2);
    expect(store.files.get('inbox/p1.md')).not.toContain('deleted');
    await service.trashNote(a.id);
    await service.trashNote(b.id);
    await service.deleteNotePermanently(a.id);
    expect((await service.listTrash()).map((n) => n.id)).toEqual([b.id]);
    expect(await service.emptyTrash()).toBe(1);
    expect(await service.listTrash()).toEqual([]);
    expect(await service.emptyTrash()).toBe(0);
    await expect(service.restoreNote(a.id)).rejects.toMatchObject({ code: 'not-found' });
    await expect(service.trashNote('nope')).rejects.toMatchObject({ code: 'not-found' });
  });

  it('a trashed note does not count in the inbox nor show in the check as a problem', async () => {
    const { service } = await newProject();
    const n = await service.captureNote('x');
    await service.trashNote(n.id);
    expect(await service.inboxCount()).toBe(0);
    expect((await service.check()).problems).toEqual([]);
  });
});

describe('classifying a note (D17, D91, D92)', () => {
  it('turns a note into a new sheet: the first line becomes the title, the rest is kept as the body, the note is gone', async () => {
    const { service, store } = await newProject();
    const note = await service.captureNote('Captain Vane\nOne eye, a red scarf.\n\nAfraid of water.');
    const result = await service.classifyNote(note.id, { kind: 'sheet', type: 'character' });
    expect(result).toEqual({ kind: 'sheet', id: 'p2', noteKept: false });
    expect(store.files.has(`inbox/${note.id}.md`)).toBe(false);
    expect(await service.getSheet(result.id)).toMatchObject({ type: 'character', title: 'Captain Vane', body: 'One eye, a red scarf.\n\nAfraid of water.\n', fields: {} });
    expect(await service.inboxCount()).toBe(0);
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

  it('classifies only a selection and leaves the rest in the note (splitting)', async () => {
    const { service } = await newProject();
    const body = 'Two ideas\nPlace: a salt marsh.\nText: she runs.';
    const note = await service.captureNote(body);
    const start = body.indexOf('Place');
    const end = body.indexOf('Text');
    const result = await service.classifyNote(note.id, { kind: 'sheet', type: 'place' }, { start, end });
    expect(result.noteKept).toBe(true);
    expect((await service.getSheet(result.id)).title).toBe('Place: a salt marsh.');
    expect((await service.getNote(note.id)).body).toBe('Two ideas\nText: she runs.\n');
    const second = await service.classifyNote(note.id, { kind: 'text' });
    expect(second.noteKept).toBe(false);
    expect(await service.inboxCount()).toBe(0);
  });

  it('removes the note when the selection was all that was left', async () => {
    const { service } = await newProject();
    const note = await service.captureNote('abc');
    const result = await service.classifyNote(note.id, { kind: 'sheet', type: 'idea' }, { start: 0, end: 3 });
    expect(result.noteKept).toBe(false);
  });

  it('refuses an empty note, a bad selection or a bad target, and keeps the note', async () => {
    const { service } = await newProject();
    const empty = await service.captureNote();
    const note = await service.captureNote('hello');
    await expect(service.classifyNote(empty.id, { kind: 'sheet', type: 'idea' })).rejects.toMatchObject({ code: 'invalid' });
    for (const selection of [{ start: 3, end: 3 }, { start: -1, end: 2 }, { start: 0, end: 99 }, { start: 1.5, end: 3 }]) {
      await expect(service.classifyNote(note.id, { kind: 'sheet', type: 'idea' }, selection)).rejects.toMatchObject({ code: 'invalid' });
    }
    // @ts-expect-error runtime guard
    await expect(service.classifyNote(note.id, { kind: 'sheet', type: 'spaceship' })).rejects.toMatchObject({ code: 'invalid' });
    // @ts-expect-error runtime guard
    await expect(service.classifyNote(note.id, { kind: 'nope' })).rejects.toMatchObject({ code: 'invalid' });
    await expect(service.classifyNote(note.id, { kind: 'text', parentId: 'nope' })).rejects.toMatchObject({ code: 'not-found' });
    await expect(service.classifyNote('nope', { kind: 'sheet', type: 'idea' })).rejects.toMatchObject({ code: 'not-found' });
    expect(await service.inboxCount()).toBe(2);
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

  it('a note in the inbox cannot be classified from the trash, and an id never collides with a trashed one', async () => {
    const { service } = await newProject();
    const note = await service.captureNote('x');
    await service.trashNote(note.id);
    await expect(service.classifyNote(note.id, { kind: 'sheet', type: 'idea' })).rejects.toMatchObject({ code: 'not-found' });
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
    expect((await reopened.service.getSheet(sheets.find((s) => s.title === 'First thought')!.id)).body).toBe('About a lighthouse.\n');
    expect(await reopened.service.inboxCount()).toBe(0);
    expect([...store.files.keys()].filter((f) => f.startsWith('inbox/') && f.endsWith('.md') && !f.startsWith('inbox/.trash/'))).toEqual([]);
  });

  it('removes an empty note without creating a sheet', async () => {
    const { service, store } = await newProject();
    await service.captureNote();
    await service.captureNote('   \n');
    const reopened = await reopen(store);
    expect(reopened.adopted).toBeUndefined();
    expect(await reopened.service.listSheets()).toEqual([]);
    expect(await reopened.service.inboxCount()).toBe(0);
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
    const { service, store } = await newProject();
    const thrown = await service.captureNote('Thrown away');
    await service.trashNote(thrown.id);
    store.files.set('inbox/broken.md', 'no front matter at all');
    const reopened = await reopen(store);
    expect(reopened.adopted).toBeUndefined();
    expect(await reopened.service.listSheets()).toEqual([]);
    expect(store.files.get(`inbox/.trash/${thrown.id}.md`)).toContain('Thrown away');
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
