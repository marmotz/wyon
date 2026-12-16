import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import * as exchange from '@wyon/exchange';
import { AppService, ProjectService } from '@wyon/core';
import { directoryExists, diskFiles } from './files';
import { createFsStore } from './fs-store';
import { createLanguagePackSource } from './language-source';

const LANGUAGES = join(import.meta.dirname, '..', '..', '..', 'languages');
const STARTERS = ['en-gb-novel', 'en-us-novel', 'fr-novel'];
const temp = (): Promise<string> => mkdtemp(join(tmpdir(), 'wyon-app-'));

describe('the application on real folders', () => {
  it('keeps the settings and global profiles in the data folder, across restarts', async () => {
    const data = join(await temp(), 'userData'); // the folder does not exist yet: created on first write
    const first = new AppService({ config: createFsStore(data), languages: createLanguagePackSource(LANGUAGES) });
    expect((await first.getSettings()).versionsKept).toBe(10);
    await first.updateSettings({ language: 'en-US', versionsKept: 5, statuses: [{ id: 'todo' }, { id: 'revised', name: 'Revised' }] });
    await first.rememberProject('/books/novel', 'Novel');
    const profile = (await first.starterProfile('fr'))!;
    await first.saveGlobalProfile({ ...profile, id: 'fr-short', name: 'Français, nouvelle' });

    const second = new AppService({ config: createFsStore(data), languages: createLanguagePackSource(LANGUAGES) });
    expect(await second.getSettings()).toMatchObject({ language: 'en-US', versionsKept: 5, statuses: [{ id: 'todo' }, { id: 'revised', name: 'Revised' }], recentProjects: [{ folder: '/books/novel', title: 'Novel' }] });
    expect((await second.listProfiles()).map((e) => [e.source, e.profile.id])).toEqual([
      ...STARTERS.map((id) => ['starter', id]),
      ['global', 'fr-short'],
    ]);
    expect((await readdir(data)).sort()).toEqual(['profiles', 'settings.yaml']);
    expect(await readFile(join(data, 'settings.yaml'), 'utf8')).toContain('versionsKept: 5');
  });

  it('forgets a recent project whose folder was deleted, and keeps the others, across restarts', async () => {
    const root = await temp();
    const data = join(root, 'userData');
    const kept = join(root, 'kept');
    const gone = join(root, 'gone');
    await mkdir(kept);
    await mkdir(gone);
    const deps = { config: createFsStore(data), languages: createLanguagePackSource(LANGUAGES), folderExists: directoryExists };
    const first = new AppService(deps);
    await first.rememberProject(gone, 'Gone');
    await first.rememberProject(kept, 'Kept');
    await rm(gone, { recursive: true });

    expect((await first.listRecentProjects()).map((r) => r.folder)).toEqual([kept]);
    const second = new AppService({ ...deps, config: createFsStore(data) });
    expect((await second.getSettings()).recentProjects.map((r) => r.folder)).toEqual([kept]);
    expect(await readFile(join(data, 'settings.yaml'), 'utf8')).not.toContain('Gone');
  });

  it('a project on disk: versions, progress and an export written to a chosen file', async () => {
    const folder = await temp();
    const app = new AppService({ config: createFsStore(await temp()), languages: createLanguagePackSource(LANGUAGES) });
    await app.updateSettings({ versionsKept: 2 });
    const deps = { exchange, keepVersions: async () => (await app.getSettings()).versionsKept, starterProfile: (l: string) => app.starterProfile(l) };
    const service = await ProjectService.create(createFsStore(folder), { title: 'On disk', language: 'fr' }, deps);
    const text = await service.createText({ title: 'Chapitre un', body: 'Elle dit "oui".\n' });
    for (const body of ['Un.\n', 'Deux mots.\n', 'Trois mots ici.\n']) {
      await service.saveText(text.id, body);
      await service.recordTextVersion(text.id);
    }
    expect(await service.listTextVersions(text.id)).toHaveLength(2);
    expect(await readdir(join(folder, 'textes', '.versions', text.id))).toHaveLength(2);
    expect((await service.getProgress()).totalWords).toBe(3);
    expect(await readFile(join(folder, 'progress.yaml'), 'utf8')).toContain('added:');

    const typo = await service.applyProfileToText(text.id);
    expect(typo.changed).toBe(false); // nothing to fix in this prose
    await service.saveText(text.id, 'Elle dit "oui" : vraiment ?\n');
    expect((await service.applyProfileToText(text.id)).body).toBe('Elle dit « oui » : vraiment ?\n');

    const artifact = await service.buildExport({ format: 'docx' });
    const out = join(await temp(), artifact.fileName);
    await diskFiles.writeFile(out, artifact.content);
    expect([...(await readFile(out)).subarray(0, 2)]).toEqual([80, 75]);
    expect((await readdir(join(folder, '.exports'))).sort()).toEqual([artifact.exportId, `${artifact.exportId}.yaml`].sort());

    const bad = join(await temp(), 'plain.docx');
    await writeFile(bad, 'not a zip');
    await expect(service.importWordFeedback(await diskFiles.readFile(bad, 1000), 'plain.docx')).rejects.toMatchObject({ code: 'invalid' });
  });
});
