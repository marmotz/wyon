import { describe, expect, it } from 'vitest';
import { createMemoryStore } from '../memory-store';
import { deleteExportSnapshot, listExportSnapshots, loadExportSnapshot, saveExportSnapshot } from './snapshots';

const SNAPSHOT = {
  exportId: 'exp-1',
  createdAt: '2026-12-15T10:00:00.000Z',
  texts: {
    t1: { title: 'The harbour', paragraphs: ['First [^]paragraph.', 'Second one.'] },
    'bad id': { title: 'Skipped', paragraphs: ['x'] },
    t2: { title: 'Empty', paragraphs: [] },
  },
};

describe('export snapshots (T24)', () => {
  it('keeps readable files and reads the same snapshot back', async () => {
    const store = createMemoryStore();
    await saveExportSnapshot(store, SNAPSHOT, { format: 'docx', targets: ['Bob'] });
    expect([...store.files.keys()].sort()).toEqual(['.exports/exp-1.yaml', '.exports/exp-1/t1.md', '.exports/exp-1/t2.md']);
    expect(store.files.get('.exports/exp-1/t1.md')).toBe('# The harbour\n\nFirst [^]paragraph.\n\nSecond one.\n');
    expect(await loadExportSnapshot(store, 'exp-1')).toEqual({
      exportId: 'exp-1',
      createdAt: SNAPSHOT.createdAt,
      texts: { t1: { title: 'The harbour', paragraphs: ['First [^]paragraph.', 'Second one.'] }, t2: { title: 'Empty', paragraphs: [] } },
    });
  });

  it('lists newest first with targets, and ignores unreadable manifests', async () => {
    const store = createMemoryStore({ '.exports/broken.yaml': ': [', '.exports/notes.txt': 'x' });
    await saveExportSnapshot(store, SNAPSHOT, { format: 'docx', targets: ['Bob'] });
    await saveExportSnapshot(store, { ...SNAPSHOT, exportId: 'exp-2', createdAt: '2026-12-16T10:00:00.000Z' }, { format: 'docx', targets: [] });
    const list = await listExportSnapshots(store);
    expect(list.map((e) => e.exportId)).toEqual(['exp-2', 'exp-1']);
    expect(list[1]).toMatchObject({ targets: ['Bob'], format: 'docx' });
  });

  it('a missing or deleted snapshot is null, and a path-like id is refused', async () => {
    const store = createMemoryStore();
    expect(await loadExportSnapshot(store, 'nope')).toBeNull();
    await saveExportSnapshot(store, SNAPSHOT, { format: 'docx', targets: [] });
    await deleteExportSnapshot(store, 'exp-1');
    expect(await loadExportSnapshot(store, 'exp-1')).toBeNull();
    expect(store.files.size).toBe(0);
    await expect(loadExportSnapshot(store, '../plan')).rejects.toMatchObject({ code: 'invalid' });
    await expect(saveExportSnapshot(store, { ...SNAPSHOT, exportId: '.hidden' }, { format: 'docx', targets: [] })).rejects.toMatchObject({ code: 'invalid' });
  });
});
