import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { setupHarness } from '../../testing/harness';
import { reviewed } from '../../testing/reviewed-project';
import { appendParagraph, stripMarkers } from '../../testing/word-reviewer';
import { Notifier } from '../core/util/notifier';
import { FeedbackStore } from './feedback-store';

describe('FeedbackStore', () => {
  it('does nothing without a project', async () => {
    await setupHarness();
    const store = TestBed.inject(FeedbackStore);
    await store.load();
    expect(store.rounds()).toEqual([]);
  });

  it('imports a Word file, lists its items and selects the first', async () => {
    const { store } = await reviewed();
    expect(await store.importWord()).toMatchObject({ items: 2 });
    expect(store.rounds()).toHaveLength(1);
    expect(store.items()).toHaveLength(2);
    expect(store.selected()).not.toBeNull();
    expect(store.snapshots()).toHaveLength(1);
    expect(TestBed.inject(Notifier).notices().some((n) => n.key === 'feedback.imported')).toBe(true);
  });

  it('returns null when the file dialog is cancelled', async () => {
    const { store, desk } = await reviewed();
    desk.cancelNextImport();
    expect(await store.importWord()).toBeNull();
    expect(store.rounds()).toEqual([]);
  });

  it('filters by person, type and status', async () => {
    const { store } = await reviewed();
    await store.importWord();
    await store.setFilter({ person: 'Bob' });
    expect(store.items().map((i) => i.author)).toEqual(['Bob']);
    await store.setFilter({ person: null, type: 'change' });
    expect(store.items().map((i) => i.kind)).toEqual(['replacement']);
    await store.setFilter({ type: '', status: 'accepted' });
    expect(store.items()).toEqual([]);
    expect(store.selected()).toBeNull();
    await store.setFilter({ status: null });
    expect(store.items()).toHaveLength(2);
  });

  it('associates an author with a person, and offers that person for filtering', async () => {
    const { store } = await reviewed();
    const round = (await store.importWord())!;
    await store.mapAuthor(round.id, 'Bob', ' Editor ');
    expect(store.rounds()[0]!.authors.find((a) => a.name === 'Bob')?.person).toBe('Editor');
    expect(store.persons()).toEqual(['Editor']);
    expect(store.people()).toEqual(['Alice', 'Editor']);
    await store.setFilter({ person: 'Editor' });
    expect(store.items()).toHaveLength(1);
    await store.mapAuthor(round.id, 'Bob', '');
    expect(store.persons()).toEqual([]);
  });

  it('moves from one item to the next and wraps around', async () => {
    const { store } = await reviewed();
    await store.importWord();
    const [first, second] = store.items();
    expect(store.selectedId()).toBe(first!.id);
    store.move(1);
    expect(store.selectedId()).toBe(second!.id);
    store.move(1);
    expect(store.selectedId()).toBe(first!.id);
    store.move(-1);
    expect(store.selectedId()).toBe(second!.id);
  });

  it('accepts a change into the text, a version is recorded first, and the counter drops', async () => {
    const { api, store, text } = await reviewed();
    await store.importWord();
    const change = store.items().find((i) => i.kind === 'replacement')!;
    expect(await store.accept(change.id)).toBe(true);
    expect((await api.getText(text.id)).body).toContain('The storm had not stopped');
    expect((await api.listTextVersions(text.id)).length).toBe(1);
    expect(store.items().find((i) => i.id === change.id)?.status).toBe('accepted');
  });

  it('accepts a change after the author edited it', async () => {
    const { api, store, text } = await reviewed();
    await store.importWord();
    const change = store.items().find((i) => i.kind === 'replacement')!;
    await store.accept(change.id, 'blizzard');
    expect((await api.getText(text.id)).body).toContain('The blizzard had not stopped');
  });

  it('keeps a change open and flags a conflict when its passage is gone', async () => {
    const { api, store, text } = await reviewed();
    await store.importWord();
    const change = store.items().find((i) => i.kind === 'replacement')!;
    await api.saveText(text.id, 'Entirely rewritten.\n');
    expect(await store.accept(change.id)).toBe(false);
    expect(store.conflicts().has(change.id)).toBe(true);
    expect(store.items().find((i) => i.id === change.id)?.status).toBe('open');
    expect((await api.getText(text.id)).body).toBe('Entirely rewritten.\n');
    // refusing it clears nothing but lets the author move on; reopening forgets the conflict
    await store.refuse(change.id);
    await store.reopen(change.id);
    expect(store.conflicts().has(change.id)).toBe(false);
  });

  it('refuses, resolves, reopens and replies', async () => {
    const { store } = await reviewed();
    await store.importWord();
    const comment = store.items().find((i) => i.kind === 'comment')!;
    await store.refuse(comment.id);
    expect(store.items().find((i) => i.id === comment.id)?.status).toBe('refused');
    await store.reopen(comment.id);
    await store.resolve(comment.id);
    expect(store.items().find((i) => i.id === comment.id)?.status).toBe('resolved');
    await store.reply(comment.id, ' Two days. ');
    expect(store.items().find((i) => i.id === comment.id)?.replies).toMatchObject([{ text: 'Two days.', own: true }]);
    expect(await store.reply(comment.id, '  ')).toBe(false);
  });

  it('places an item that found no text, then takes it', async () => {
    const { store, text } = await reviewed(async (zip) => {
      await stripMarkers(zip);
      await appendParagraph(zip, 'A brand new paragraph nobody can find.', 'Alice');
    });
    const round = (await store.importWord())!;
    const lost = store.items().find((i) => i.after === 'A brand new paragraph nobody can find.')!;
    expect(lost.textId).toBeNull();
    await store.setFilter({ unattached: true });
    expect(store.items()).toHaveLength(round.unattached);
    expect(await store.attach(lost.id, text.id)).toBe(true);
    expect(store.items()).toHaveLength(round.unattached - 1);
    await store.setFilter({ unattached: null });
    expect(store.items().find((i) => i.id === lost.id)).toMatchObject({ textId: text.id, how: 'manual' });
  });

  it('deletes a round and a kept export', async () => {
    const { store } = await reviewed();
    const round = (await store.importWord())!;
    await store.setFilter({ roundId: round.id });
    expect(await store.deleteRound(round.id)).toBe(true);
    expect(store.rounds()).toEqual([]);
    expect(store.filter().roundId).toBeUndefined();
    expect(await store.deleteSnapshot(store.snapshots()[0]!.exportId)).toBe(true);
    expect(store.snapshots()).toEqual([]);
  });

  it('shows a notice for an error that is not a conflict', async () => {
    const { store } = await reviewed();
    await store.importWord();
    expect(await store.accept('nope')).toBe(false);
    expect(TestBed.inject(Notifier).notices().some((n) => n.key === 'error.not-found')).toBe(true);
    expect(await store.deleteSnapshot('../escape')).toBe(false);
  });
});
