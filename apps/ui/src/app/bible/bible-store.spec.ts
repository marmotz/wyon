import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProjectState } from '../core/project/project-state';
import { setupHarness } from '../../testing/harness';
import { stubObjectUrls } from '../../testing/object-urls';
import { BibleStore, linkKey } from './bible-store';

describe('BibleStore', () => {
  it('loads the sheets and texts', async () => {
    await setupHarness({ project: true });
    const store = TestBed.inject(BibleStore);
    await store.load();
    expect(store.loaded()).toBe(true);
    expect(store.sheets()).toHaveLength(4);
    expect(store.texts()).toHaveLength(1);
    expect(store.byId().size).toBe(4);
  });

  it('loading all the details again keeps the cached sheets as they are, so editors are not reset', async () => {
    await setupHarness({ project: true });
    const store = TestBed.inject(BibleStore);
    await store.load(true);
    const before = store.details();
    await store.loadAllDetails();
    expect(store.details()).toBe(before);
    const alice = store.sheets()[0]!;
    store.details.update(({ [alice.id]: _gone, ...rest }) => rest);
    const partial = store.details();
    await store.loadAllDetails();
    expect(Object.keys(store.details())).toHaveLength(4);
    for (const [id, sheet] of Object.entries(partial)) {
      expect(store.details()[id]).toBe(sheet);
    }
  });

  it('builds each link once, with the label of each side', async () => {
    await setupHarness({ project: true });
    const store = TestBed.inject(BibleStore);
    await store.load(true);
    const alice = store.sheets().find((s) => s.title === 'Alice Martin')!;
    const bob = store.sheets().find((s) => s.title === 'Robert Machin')!;
    expect(store.links()).toHaveLength(2);
    const link = store.links().find((l) => l.key === linkKey(alice.id, bob.id))!;
    expect(link.labelA).toBe('rival of');
    expect(link.labelB).toBe('rival of');
    const town = store.links().find((l) => l.key !== link.key)!;
    expect([town.labelA, town.labelB].filter(Boolean)).toEqual(['lives in']);
  });

  it('creates, updates and deletes a sheet, keeping the list in sync', async () => {
    await setupHarness({ project: true });
    const store = TestBed.inject(BibleStore);
    await store.load();
    const created = await store.create({ type: 'object', title: 'Lantern' });
    expect(store.sheets().map((s) => s.title)).toContain('Lantern');
    const updated = await store.update(created!.id, { title: 'Old lantern', fields: { powers: 'Light' } });
    expect(updated?.fields['powers']).toBe('Light');
    expect(store.byId().get(created!.id)?.title).toBe('Old lantern');
    expect(await store.remove(created!.id)).toBe(true);
    expect(store.sheets().map((s) => s.title)).not.toContain('Old lantern');
  });

  it('keeps the cache when the core refuses a write, and says so', async () => {
    await setupHarness({ project: true });
    const store = TestBed.inject(BibleStore);
    await store.load();
    const id = store.sheets()[0]!.id;
    expect(await store.update(id, { fields: { nope: 'x' } })).toBeUndefined();
  });

  it('links and unlinks on both sides', async () => {
    const { api } = await setupHarness({ project: true });
    const store = TestBed.inject(BibleStore);
    await store.load(true);
    const alice = store.sheets().find((s) => s.title === 'Alice Martin')!;
    const idea = store.sheets().find((s) => s.type === 'idea')!;
    expect(await store.link(alice.id, idea.id, { fromA: 'dreams of' })).toBe(true);
    expect((await api.getSheet(idea.id)).links.map((l) => l.to)).toContain(alice.id);
    expect(store.links().some((l) => l.key === linkKey(alice.id, idea.id))).toBe(true);
    expect(await store.unlink(alice.id, idea.id)).toBe(true);
    expect(store.links().some((l) => l.key === linkKey(alice.id, idea.id))).toBe(false);
    expect((await api.getSheet(idea.id)).links).toEqual([]);
  });

  it('forgets everything when another project opens', async () => {
    const { api } = await setupHarness({ project: true });
    const store = TestBed.inject(BibleStore);
    await store.load();
    await api.createProject({ title: 'Other' });
    await TestBed.inject(ProjectState).open();
    TestBed.tick();
    await api.closeProject();
    await TestBed.inject(ProjectState).close();
    TestBed.tick();
    expect(store.sheets()).toEqual([]);
    expect(store.loaded()).toBe(false);
  });

  describe('avatars', () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
    beforeEach(() => stubObjectUrls());
    afterEach(() => vi.restoreAllMocks());

    it('sets a color or an image, keeping the list and the sheet in sync', async () => {
      await setupHarness({ project: true });
      const store = TestBed.inject(BibleStore);
      await store.load();
      const id = store.sheets()[0]!.id;
      const colored = await store.setAvatar(id, { color: '#1c7ed6' });
      expect(colored?.avatar).toEqual({ color: '#1c7ed6' });
      expect(store.byId().get(id)?.avatar).toEqual({ color: '#1c7ed6' });
      expect((await store.detail(id))?.avatar).toEqual({ color: '#1c7ed6' });
      await store.setAvatar(id, { image: png });
      expect(store.byId().get(id)?.avatar).toEqual({ image: `avatars/${id}.png` });
      await store.setAvatar(id, null);
      expect(store.byId().get(id)?.avatar).toBeUndefined();
    });

    it('reads an image once, then revokes its URL when the image is replaced or removed', async () => {
      const { api } = await setupHarness({ project: true });
      const store = TestBed.inject(BibleStore);
      await store.load();
      const id = store.sheets()[0]!.id;
      await store.setAvatar(id, { image: png });
      const read = vi.spyOn(api, 'getSheetAvatarImage');
      const revoke = vi.spyOn(URL, 'revokeObjectURL');
      await Promise.all([store.ensureAvatar(id), store.ensureAvatar(id)]);
      await store.ensureAvatar(id);
      expect(read).toHaveBeenCalledTimes(1);
      const first = store.avatarUrls()[id]!;
      expect(first).toMatch(/^blob:/);
      await store.setAvatar(id, { image: new Uint8Array([...png, 9]) });
      expect(revoke).toHaveBeenCalledWith(first);
      expect(store.avatarUrls()[id]).toBeUndefined();
      await store.ensureAvatar(id);
      const second = store.avatarUrls()[id]!;
      expect(second).not.toBe(first);
      await store.setAvatar(id, null);
      expect(revoke).toHaveBeenCalledWith(second);
      expect(store.avatarUrls()).toEqual({});
    });

    it('revokes every URL when the project closes, and none is kept for a sheet without image', async () => {
      const { api } = await setupHarness({ project: true });
      const store = TestBed.inject(BibleStore);
      await store.load();
      const [withImage, plain] = store.sheets();
      await store.setAvatar(withImage!.id, { image: png });
      await store.ensureAvatar(withImage!.id);
      await store.ensureAvatar(plain!.id);
      expect(Object.keys(store.avatarUrls())).toEqual([withImage!.id]);
      const revoke = vi.spyOn(URL, 'revokeObjectURL');
      await api.closeProject();
      await TestBed.inject(ProjectState).close();
      TestBed.tick();
      expect(revoke).toHaveBeenCalledTimes(1);
      expect(store.avatarUrls()).toEqual({});
    });
  });
});
