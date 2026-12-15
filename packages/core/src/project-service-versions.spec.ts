import { describe, expect, it } from 'vitest';
import { applyHunks } from './versions';
import { bookProject } from '../test/support';

const edit = (body: string, from: string, to: string): string => body.replace(from, to);

describe('versions of a text (T10, D72 to D74)', () => {
  it('records a readable snapshot next to the text, only when the prose changed', async () => {
    const { service, store, harbour } = await bookProject();
    expect(await service.recordTextVersion(harbour.id)).toEqual({ versionId: expect.stringMatching(/^2026-12-15T/) });
    const [file] = [...store.files.keys()].filter((p) => p.startsWith(`textes/.versions/${harbour.id}/`));
    expect(file).toMatch(/\.md$/);
    expect(store.files.get(file)).toBe(harbour.body);
    expect(await service.recordTextVersion(harbour.id)).toEqual({ versionId: null });
    expect(await service.listTextVersions(harbour.id)).toHaveLength(1);
  });

  it('lists versions newest first with words added and removed since', async () => {
    const { service, harbour } = await bookProject();
    await service.recordTextVersion(harbour.id);
    await service.saveText(harbour.id, edit(harbour.body, 'old lighthouse', 'ancient lighthouse and a gull'));
    await service.recordTextVersion(harbour.id);
    await service.saveText(harbour.id, edit(harbour.body, 'old lighthouse', 'ancient lighthouse and a gull').replace('Marie', 'Anne'));
    const list = await service.listTextVersions(harbour.id);
    expect(list).toHaveLength(2);
    expect(list[0].savedAt > list[1].savedAt).toBe(true);
    expect(list[0]).toMatchObject({ added: 1, removed: 1 });
    expect(list[1]).toMatchObject({ added: 5, removed: 2 });
  });

  it('keeps the number of versions set globally, 0 keeping all', async () => {
    let keep = 2;
    const { service, harbour } = await bookProject({ keepVersions: () => keep });
    for (const word of ['a', 'b', 'c', 'd']) {
      await service.saveText(harbour.id, `${word}\n`);
      await service.recordTextVersion(harbour.id);
    }
    expect(await service.listTextVersions(harbour.id)).toHaveLength(2);
    keep = 0;
    for (const word of ['e', 'f', 'g']) {
      await service.saveText(harbour.id, `${word}\n`);
      await service.recordTextVersion(harbour.id);
    }
    expect(await service.listTextVersions(harbour.id)).toHaveLength(5);
  });

  it('compares a version with the current prose in readable blocks', async () => {
    const { service, harbour } = await bookProject();
    const { versionId } = await service.recordTextVersion(harbour.id);
    const changed = edit(edit(harbour.body, 'dawn', 'dusk'), 'roofs', 'rooftops');
    await service.saveText(harbour.id, changed);
    const comparison = await service.compareTextVersion(harbour.id, versionId!);
    expect(comparison.current).toBe(changed);
    expect(comparison.previous).toBe(harbour.body);
    expect(comparison.hunks).toHaveLength(2);
    expect(comparison.hunks[0]).toMatchObject({ oldText: 'dawn', newText: 'dusk' });
    expect(applyHunks(comparison.current, comparison.hunks)).toBe(harbour.body);
  });

  it('restores chosen blocks only, recording the current prose first', async () => {
    const { service, harbour } = await bookProject();
    const { versionId } = await service.recordTextVersion(harbour.id);
    const changed = edit(edit(harbour.body, 'dawn', 'dusk'), 'roofs', 'rooftops');
    await service.saveText(harbour.id, changed);
    const restored = await service.restoreTextHunks(harbour.id, versionId!, [1]);
    expect(restored.body).toBe(edit(changed, 'rooftops', 'roofs'));
    expect(restored.savedVersionId).not.toBeNull();
    expect((await service.getText(harbour.id)).body).toBe(restored.body);
    // the version recorded before is the text as it was: the restoration can be undone
    const versions = await service.listTextVersions(harbour.id);
    expect(versions).toHaveLength(2);
    const undo = await service.compareTextVersion(harbour.id, restored.savedVersionId!);
    expect(applyHunks(undo.current, undo.hunks)).toBe(changed);
  });

  it('taking every block gives the old prose back exactly', async () => {
    const { service, harbour } = await bookProject();
    const { versionId } = await service.recordTextVersion(harbour.id);
    await service.saveText(harbour.id, 'Something else entirely.\n');
    const { hunks } = await service.compareTextVersion(harbour.id, versionId!);
    const restored = await service.restoreTextHunks(harbour.id, versionId!, hunks.map((_, i) => i));
    expect(restored.body).toBe(harbour.body);
  });

  it('refuses unknown versions, bad ids and blocks that do not exist', async () => {
    const { service, harbour } = await bookProject();
    const { versionId } = await service.recordTextVersion(harbour.id);
    await service.saveText(harbour.id, 'Other.\n');
    await expect(service.compareTextVersion(harbour.id, '../../plan')).rejects.toMatchObject({ code: 'invalid' });
    await expect(service.compareTextVersion(harbour.id, '2000-01-01T00-00-00-000')).rejects.toMatchObject({ code: 'not-found' });
    await expect(service.restoreTextHunks(harbour.id, versionId!, [])).rejects.toMatchObject({ code: 'invalid' });
    await expect(service.restoreTextHunks(harbour.id, versionId!, [99])).rejects.toMatchObject({ code: 'conflict' });
    await expect(service.listTextVersions('nope')).rejects.toMatchObject({ code: 'not-found' });
    expect((await service.getText(harbour.id)).body).toBe('Other.\n');
  });

  it('deleting a text deletes its versions', async () => {
    const { service, store, letter } = await bookProject();
    await service.recordTextVersion(letter.id);
    await service.deleteText(letter.id);
    expect([...store.files.keys()].some((p) => p.includes('.versions'))).toBe(false);
  });
});
