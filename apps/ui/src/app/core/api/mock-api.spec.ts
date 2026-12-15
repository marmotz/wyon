import { WyonError } from '@wyon/core';
import { describe, expect, it } from 'vitest';
import { DEMO_FOLDER, createMockApi } from './mock-api';

describe('createMockApi', () => {
  it('refuses project operations while no project is open', async () => {
    const api = createMockApi();
    await expect(api.listSheets()).rejects.toMatchObject({ code: 'not-a-project' });
    await expect(api.listSheets()).rejects.toBeInstanceOf(WyonError);
  });

  it('opens the seeded demo project with its consistency report', async () => {
    const api = createMockApi();
    const opened = await api.openProject();
    expect(opened?.folder).toBe(DEMO_FOLDER);
    expect(opened?.sheets).toBe(4);
    expect(opened?.problems).toEqual([]);
    expect((await api.listSheets()).map((s) => s.title)).toContain('Alice Martin');
    expect(await api.inboxCount()).toBe(1);
  });

  it('can start without demo data', async () => {
    const api = createMockApi({ seed: false });
    await api.openProject();
    expect(await api.listSheets()).toEqual([]);
  });

  it('creates projects in distinct folders and lists them as recent, newest first', async () => {
    const api = createMockApi();
    const a = await api.createProject({ title: 'Mon Roman' });
    const b = await api.createProject({ title: 'Mon Roman' });
    expect(a?.folder).toBe('/projects/mon-roman');
    expect(b?.folder).toBe('/projects/mon-roman-2');
    expect((await api.listRecentProjects()).map((r) => r.folder)).toEqual(['/projects/mon-roman-2', '/projects/mon-roman']);
  });

  it('reopens a recent project with its data, and refuses an unknown folder', async () => {
    const api = createMockApi();
    await api.createProject({ title: 'Book' });
    await api.createSheet({ type: 'idea', title: 'Kept' });
    await api.closeProject();
    expect(await api.openRecentProject('/projects/elsewhere')).toBeNull();
    await api.openRecentProject('/projects/book');
    expect((await api.listSheets()).map((s) => s.title)).toEqual(['Kept']);
  });

  it('serves the three starter languages with their interface strings', async () => {
    const api = createMockApi();
    const { packs } = await api.listLanguagePacks();
    expect(packs.map((p) => p.code).sort()).toEqual(['en-GB', 'en-US', 'fr']);
    expect((await api.getUiStrings('fr')).strings['app.title']).toBe('WYON');
  });

  it('keeps settings between calls', async () => {
    const api = createMockApi();
    await api.updateSettings({ versionsKept: 3 });
    expect((await api.getSettings()).versionsKept).toBe(3);
  });
});
