import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProjectState } from '../core/project/project-state';
import { setupHarness } from '../../testing/harness';
import { InboxStore, NOTE_SAVE_DELAY_MS } from './inbox-store';

describe('InboxStore', () => {
  it('lists notes, trash and plan sections', async () => {
    const { api } = await setupHarness({ project: true });
    await api.createSection({ title: 'Part 1' });
    const store = TestBed.inject(InboxStore);
    await store.refresh();
    expect(store.notes().map((n) => n.title)).toEqual(['A lighthouse keeper who never sleeps']);
    expect(store.trash()).toEqual([]);
    expect(store.sections().map((s) => s.title)).toEqual(['Part 1']);
  });

  it('searches the notes', async () => {
    const { api } = await setupHarness({ project: true });
    await api.captureNote('Something else');
    const store = TestBed.inject(InboxStore);
    await store.search('lighthouse');
    expect(store.notes()).toHaveLength(1);
    await store.search('');
    expect(store.notes()).toHaveLength(2);
  });

  it('selects a note and saves its edits continuously', async () => {
    const { api } = await setupHarness({ project: true });
    const store = TestBed.inject(InboxStore);
    await store.refresh();
    const id = store.notes()[0]!.id;
    await store.select(id);
    expect(store.body()).toContain('lighthouse');
    store.edit('Changed text');
    await store.flush();
    await store.flush();
    expect((await api.getNote(id)).body.trimEnd()).toBe('Changed text');
    expect(store.notes()[0]?.title).toBe('Changed text');
  });

  it('trashes, restores and deletes permanently, and keeps the counter passive but right', async () => {
    await setupHarness({ project: true });
    const store = TestBed.inject(InboxStore);
    const state = TestBed.inject(ProjectState);
    await store.refresh();
    const id = store.notes()[0]!.id;
    await store.select(id);
    await store.moveToTrash(id);
    expect(store.notes()).toEqual([]);
    expect(store.trash()).toHaveLength(1);
    expect(store.selectedId()).toBeNull();
    expect(state.inboxCount()).toBe(0);
    await store.restore(id);
    expect(store.notes()).toHaveLength(1);
    expect(state.inboxCount()).toBe(1);
    await store.moveToTrash(id);
    await store.deletePermanently(id);
    expect(store.trash()).toEqual([]);
  });

  it('empties the trash', async () => {
    const { api } = await setupHarness({ project: true });
    const a = await api.captureNote('a');
    const b = await api.captureNote('b');
    await api.trashNote(a.id);
    await api.trashNote(b.id);
    const store = TestBed.inject(InboxStore);
    await store.refresh();
    expect(await store.emptyTrash()).toBe(2);
    expect(store.trash()).toEqual([]);
  });

  it('does not save edits of a note shown from the trash', async () => {
    const { api } = await setupHarness({ project: true });
    const note = await api.captureNote('gone');
    await api.trashNote(note.id);
    const store = TestBed.inject(InboxStore);
    await store.refresh();
    await store.setView('trash');
    await store.select(note.id);
    // The trash only shows a summary of the note; nothing can be edited there.
    expect(store.body()).toContain('gone');
    store.edit('changed');
    await store.flush();
    expect(store.trash()[0]?.title).toBe('gone');
  });

  it('classifies a note into a new sheet: the note disappears (D17)', async () => {
    const { api } = await setupHarness({ project: true });
    const store = TestBed.inject(InboxStore);
    await store.refresh();
    const id = store.notes()[0]!.id;
    await store.select(id);
    const result = await store.classify({ kind: 'sheet', type: 'idea', title: 'Lighthouse' });
    expect(result).toMatchObject({ kind: 'sheet', noteKept: false });
    expect(store.notes()).toEqual([]);
    expect(store.selectedId()).toBeNull();
    expect((await api.listSheets()).some((s) => s.title === 'Lighthouse')).toBe(true);
  });

  it('classifies a note into a new text, in a section', async () => {
    const { api } = await setupHarness({ project: true });
    const section = await api.createSection({ title: 'Part 1' });
    const store = TestBed.inject(InboxStore);
    await store.refresh();
    const id = store.notes()[0]!.id;
    await store.select(id);
    const result = await store.classify({ kind: 'text', title: 'Opening', parentId: section.id });
    expect(result?.kind).toBe('text');
    expect((await api.listTexts()).some((t) => t.title === 'Opening')).toBe(true);
    const plan = await api.getPlan();
    expect(plan.items.find((i) => i.kind === 'section')).toMatchObject({ kind: 'section', children: [{ kind: 'text', title: 'Opening' }] });
  });

  it('splits a note: only the selection is classified, the rest stays (D91)', async () => {
    const { api } = await setupHarness({ project: true });
    const note = await api.captureNote('Keep this line\nA place called Marrow Bay');
    const store = TestBed.inject(InboxStore);
    await store.refresh();
    await store.select(note.id);
    const start = 'Keep this line\n'.length;
    store.setSelection(start, store.body().indexOf('\n', start) === -1 ? store.body().trimEnd().length : store.body().indexOf('\n', start));
    const result = await store.classify({ kind: 'sheet', type: 'place', title: 'Marrow Bay' });
    expect(result?.noteKept).toBe(true);
    expect(store.selection()).toBeNull();
    expect(store.body()).toContain('Keep this line');
    expect(store.body()).not.toContain('Marrow Bay');
    expect(store.notes().some((n) => n.id === note.id)).toBe(true);
  });

  it('classifies a note that is not the open one without using the selection', async () => {
    await setupHarness({ project: true });
    const store = TestBed.inject(InboxStore);
    await store.refresh();
    const id = store.notes()[0]!.id;
    expect(await store.classify({ kind: 'sheet', type: 'idea' }, id, true)).toMatchObject({ noteKept: false });
  });

  it('classifying without a selected note does nothing', async () => {
    await setupHarness({ project: true });
    expect(await TestBed.inject(InboxStore).classify({ kind: 'sheet', type: 'idea' })).toBeUndefined();
  });
});

describe('InboxStore debounce', () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }));
  afterEach(() => vi.useRealTimers());

  it('waits for the delay before writing', async () => {
    const { api } = await setupHarness({ project: true });
    const store = TestBed.inject(InboxStore);
    await store.refresh();
    const id = store.notes()[0]!.id;
    await store.select(id);
    store.edit('typing');
    expect((await api.getNote(id)).body).toContain('lighthouse');
    await vi.advanceTimersByTimeAsync(NOTE_SAVE_DELAY_MS);
    await store.flush();
    expect((await api.getNote(id)).body.trimEnd()).toBe('typing');
  });
});
