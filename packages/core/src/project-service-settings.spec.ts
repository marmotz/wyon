import { describe, expect, it } from 'vitest';
import { starter } from '../test/language-helpers';
import { bookProject, newProject } from '../test/support';

const DEFAULTS = [
  { id: 'todo', color: 'orange' },
  { id: 'done', color: 'green' },
];

describe('typography profile of the project (T32, T33)', () => {
  it('falls back to the starter profile of the language, then to a neutral one', async () => {
    const { service } = await bookProject();
    const current = await service.getProjectProfile();
    expect(current.embedded).toBe(false);
    expect(current.profile.id).toBe(starter('en-GB').id);
    const bare = await newProject();
    expect((await bare.service.getProjectProfile()).profile.id).toBe('neutral');
  });

  it('embeds a copy in wyon.yaml, readable by hand, and takes it back out', async () => {
    const { service, store } = await bookProject();
    const fr = starter('fr');
    const set = await service.setProjectProfile(fr);
    expect(set).toMatchObject({ embedded: true, warnings: [] });
    expect(set.profile).toEqual(fr);
    expect(store.files.get('wyon.yaml')).toContain('typographyProfile:');
    expect(store.files.get('wyon.yaml')).toContain('highPunctuation');
    expect((await service.getMeta()).typographyProfile).toMatchObject({ id: 'fr-novel' });
    const cleared = await service.setProjectProfile(null);
    expect(cleared.embedded).toBe(false);
    expect(store.files.get('wyon.yaml')).not.toContain('typographyProfile');
  });

  it('refuses something that is not a profile', async () => {
    const { service } = await bookProject();
    await expect(service.setProjectProfile({ id: 'x' } as never)).rejects.toMatchObject({ code: 'invalid' });
  });

  it('reapplies the profile to a text, versioned first, and is idempotent', async () => {
    const { service, harbour, store } = await bookProject();
    await service.setProjectProfile(starter('fr'));
    await service.saveText(harbour.id, 'Elle dit "oui" : vraiment ?\n');
    const result = await service.applyProfileToText(harbour.id);
    expect(result.changed).toBe(true);
    expect(result.body).toBe('Elle dit « oui »  : vraiment ?\n'.replace('»  :', '» :'));
    expect(result.savedVersionId).not.toBeNull();
    expect((await service.getText(harbour.id)).body).toBe(result.body);
    const [version] = await service.listTextVersions(harbour.id);
    expect(store.files.get(`textes/.versions/${harbour.id}/${version.id}.md`)).toBe('Elle dit "oui" : vraiment ?\n');
    const again = await service.applyProfileToText(harbour.id);
    expect(again).toMatchObject({ changed: false, savedVersionId: null });
  });
});

describe('per-project settings (settings.md)', () => {
  it('reads defaults and writes validated values into wyon.yaml', async () => {
    const { service, store } = await bookProject();
    expect(await service.getProjectSettings()).toEqual({ title: 'My novel', language: 'en-GB', footnotes: 'page', statuses: DEFAULTS });
    const next = await service.updateProjectSettings({ language: 'fr', footnotes: 'book-end', author: ' Ann Smith ' });
    expect(next).toEqual({ title: 'My novel', language: 'fr', footnotes: 'book-end', author: 'Ann Smith', statuses: DEFAULTS });
    expect(store.files.get('wyon.yaml')).toBe('format: 2\ntitle: My novel\nlanguage: fr\nfootnotes: book-end\nstatuses:\n  - id: todo\n    color: orange\n  - id: done\n    color: green\nauthor: Ann Smith\n');
    const back = await service.updateProjectSettings({ footnotes: 'page', author: null });
    expect(back).toEqual({ title: 'My novel', language: 'fr', footnotes: 'page', statuses: DEFAULTS });
    expect(store.files.get('wyon.yaml')).toBe('format: 2\ntitle: My novel\nlanguage: fr\nstatuses:\n  - id: todo\n    color: orange\n  - id: done\n    color: green\n');
  });

  it('refuses bad values and reads an older free-text footnote setting', async () => {
    const { service } = await bookProject();
    await expect(service.updateProjectSettings({ footnotes: 'sideways' as never })).rejects.toMatchObject({ code: 'invalid' });
    await expect(service.updateProjectSettings({ language: ' ' })).rejects.toMatchObject({ code: 'invalid' });
    await service.updateMeta({ footnotes: 'end' });
    expect((await service.getProjectSettings()).footnotes).toBe('book-end');
  });
});

describe('project statuses through the settings', () => {
  it('replaces the list, trimming names and keeping the order', async () => {
    const { service, store } = await bookProject();
    const next = await service.updateProjectSettings({
      statuses: [{ id: ' draft ', name: ' Draft ', color: 'blue' }, { id: 'todo', color: 'orange' }, { id: 'done', color: 'green' }],
    });
    expect(next.statuses).toEqual([{ id: 'draft', name: 'Draft', color: 'blue' }, ...DEFAULTS]);
    expect(store.files.get('wyon.yaml')).toContain('name: Draft');
    expect((await service.getProjectSettings()).statuses).toEqual(next.statuses);
  });

  it('refuses empty or duplicate ids and a missing or unknown colour', async () => {
    const { service } = await bookProject();
    const bad = (statuses: unknown) => service.updateProjectSettings({ statuses: statuses as never });
    await expect(bad([{ id: ' ', color: 'blue' }])).rejects.toMatchObject({ code: 'invalid' });
    await expect(bad([{ id: 'a', color: 'blue' }, { id: 'a', color: 'red' }])).rejects.toMatchObject({ code: 'invalid' });
    await expect(bad([{ id: 'a' }])).rejects.toMatchObject({ code: 'invalid' });
    await expect(bad([{ id: 'a', color: 'mauve' }])).rejects.toMatchObject({ code: 'invalid' });
    await expect(bad('todo')).rejects.toMatchObject({ code: 'invalid' });
  });

  it('refuses to remove a status carried by a text or a sheet, allows it once unused', async () => {
    const { service, harbour } = await bookProject();
    await service.updateText(harbour.id, { status: 'todo' });
    await expect(service.updateProjectSettings({ statuses: [{ id: 'done', color: 'green' }] })).rejects.toMatchObject({ code: 'invalid' });
    expect((await service.getProjectSettings()).statuses).toEqual(DEFAULTS);
    await service.updateText(harbour.id, { status: 'done' });
    const next = await service.updateProjectSettings({ statuses: [{ id: 'done', color: 'green' }] });
    expect(next.statuses).toEqual([{ id: 'done', color: 'green' }]);
  });

  it('also protects a status carried by a sheet', async () => {
    const { service } = await bookProject();
    await service.createSheet({ type: 'place', title: 'Paris', status: 'todo' });
    await expect(service.updateProjectSettings({ statuses: [{ id: 'done', color: 'green' }] })).rejects.toMatchObject({ code: 'invalid' });
  });
});
