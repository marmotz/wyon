import { WyonError } from '@wyon/core';
import { describe, expect, it, vi } from 'vitest';
import { createWordDesk } from '../../../testing/word-desk';
import { addComment, trackReplace } from '../../../testing/word-reviewer';
import { DEMO_FOLDER, createMockApi } from './mock-api';

describe('createMockApi', () => {
  it('refuses project operations while no project is open', async () => {
    const api = createMockApi();
    await expect(api.listSheets()).rejects.toMatchObject({ code: 'not-a-project' });
    await expect(api.listSheets()).rejects.toBeInstanceOf(WyonError);
  });

  it('opens the seeded demo project with its consistency report', async () => {
    const api = createMockApi();
    const outcome = await api.openProject();
    expect(outcome?.kind).toBe('opened');
    const opened = outcome?.kind === 'opened' ? outcome.project : undefined;
    expect(opened?.folder).toBe(DEMO_FOLDER);
    expect(opened?.sheets).toBe(4);
    expect(opened?.problems).toEqual([]);
    expect((await api.listSheets()).map((s) => s.title)).toContain('Alice Martin');
    expect(opened?.adopted).toBeUndefined();
  });

  it('keeps sheet avatars in memory: a color, an image read back, then removal', async () => {
    const api = createMockApi();
    await api.openProject();
    const [sheet] = await api.listSheets();
    const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 7]);
    expect((await api.setSheetAvatar(sheet!.id, { color: '#d6336c' })).avatar).toEqual({ color: '#d6336c' });
    expect(await api.getSheetAvatarImage(sheet!.id)).toBeNull();
    expect((await api.setSheetAvatar(sheet!.id, { image: bytes })).avatar).toEqual({ image: `avatars/${sheet!.id}.png` });
    expect(await api.getSheetAvatarImage(sheet!.id)).toEqual(bytes);
    expect((await api.listSheets()).find((s) => s.id === sheet!.id)?.avatar).toEqual({ image: `avatars/${sheet!.id}.png` });
    await api.setSheetAvatar(sheet!.id, null);
    expect(await api.getSheetAvatarImage(sheet!.id)).toBeNull();
    expect((await api.getSheet(sheet!.id)).avatar).toBeUndefined();
  });

  it('reports the opened project of the window, and nothing once it is closed', async () => {
    const api = createMockApi();
    expect(await api.getOpenedProject()).toBeNull();
    await api.openProject();
    expect((await api.getOpenedProject())?.folder).toBe(DEMO_FOLDER);
    await api.closeProject();
    expect(await api.getOpenedProject()).toBeNull();
    expect(await api.resolvePendingOpen('cancel')).toBeNull();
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
    expect(a?.kind === 'opened' && a.project.folder).toBe('/projects/mon-roman');
    expect(b?.kind === 'opened' && b.project.folder).toBe('/projects/mon-roman-2');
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

  it('turns the notes left in the inbox into idea sheets when a recent project reopens, and says how many', async () => {
    const api = createMockApi();
    await api.createProject({ title: 'Book' });
    await api.captureNote('Left behind');
    await api.closeProject();
    const reopened = await api.openRecentProject('/projects/book');
    expect(reopened).toMatchObject({ kind: 'opened', project: { adopted: 1 } });
    expect(await api.getOpenedProject()).not.toHaveProperty('adopted');
    expect((await api.listSheets()).map((s) => [s.type, s.title])).toEqual([['idea', 'Left behind']]);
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

  describe('exports and Word import', () => {
    it('refuses them while no project is open', async () => {
      const api = createMockApi();
      await expect(api.exportProject({ format: 'txt' })).rejects.toMatchObject({ code: 'not-a-project' });
      await expect(api.importWord()).rejects.toMatchObject({ code: 'not-a-project' });
    });

    it('writes an export through the save dialog and reports what was written', async () => {
      const desk = createWordDesk();
      const api = createMockApi({ ...desk.options });
      await api.openProject();
      const result = await api.exportProject({ format: 'markdown' });
      expect(result).toMatchObject({ format: 'markdown', path: '/exports/demo-project.md', texts: 1 });
      expect(result!.bytes).toBeGreaterThan(0);
      expect(desk.saved[0]!.content).toContain('The rain had not stopped');
    });

    it('writes nothing when the save dialog is cancelled', async () => {
      const api = createMockApi({ saveFile: async () => null });
      await api.openProject();
      expect(await api.exportProject({ format: 'txt' })).toBeNull();
    });

    it('exports the other formats too, a PDF as a printable page', async () => {
      const desk = createWordDesk();
      const api = createMockApi({ ...desk.options });
      await api.openProject();
      for (const format of ['txt', 'epub', 'pdf', 'docx'] as const) {
        expect((await api.exportProject({ format }))?.format).toBe(format);
      }
      expect(desk.saved.map((a) => a.renderPdf)).toEqual([false, false, true, false]);
      expect(typeof desk.saved[2]!.content).toBe('string');
    });

    it('refuses a selection that holds nothing, with the core error', async () => {
      const api = createMockApi({ ...createWordDesk().options });
      await api.openProject();
      await expect(api.exportProject({ format: 'txt', selection: ['nope'] })).rejects.toMatchObject({ code: 'not-found' });
    });

    it('imports an annotated Word file into a feedback round, and keeps a snapshot of the export', async () => {
      const desk = createWordDesk();
      const api = createMockApi({ ...desk.options });
      await api.openProject();
      await desk.review(api, async (zip) => {
        await trackReplace(zip, 'rain', 'storm', 'Alice');
        await addComment(zip, 'three days', 'How long?', 'Bob');
      });
      const round = await api.importWord();
      expect(round).toMatchObject({ fileName: 'review.docx', items: 2, open: 2, unattached: 0, snapshotUsed: true });
      expect((await api.listFeedback()).map((i) => i.kind).sort()).toEqual(['comment', 'replacement']);
      expect(await api.listExportSnapshots()).toHaveLength(1);
    });

    it('returns null when the open dialog is cancelled, and refuses a file that is not Word', async () => {
      const desk = createWordDesk();
      const api = createMockApi({ ...desk.options });
      await api.openProject();
      expect(await api.importWord()).toBeNull();
      const bad = createMockApi({ pickWordFile: async () => ({ buffer: new Uint8Array([1, 2, 3]), fileName: 'x.docx' }) });
      await bad.openProject();
      await expect(bad.importWord()).rejects.toMatchObject({ code: 'invalid' });
    });
  });

  it('adds words to a dictionary, the project one needing an open project', async () => {
    const api = createMockApi();
    await expect(api.addWord('Wyon', 'project')).rejects.toMatchObject({ code: 'not-a-project' });
    await api.addWord('Wyon', 'global');
    await api.openProject();
    await api.addWord('Brindemer', 'project');
    await expect(api.replaceMisspelling('x')).resolves.toBeUndefined();
  });

  it('hands every listener the right clicks the page left alone, as the shell does', async () => {
    const api = createMockApi();
    const first = vi.fn();
    const second = vi.fn();
    const stops = [api.onContextMenu(first), api.onContextMenu(second)];
    const rightClick = async (prevent = false) => {
      const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 3, clientY: 4 });
      if (prevent) event.preventDefault();
      document.body.dispatchEvent(event);
      await Promise.resolve();
    };
    await rightClick(true);
    expect(first).not.toHaveBeenCalled();
    await rightClick();
    expect(second).toHaveBeenCalledWith({ x: 3, y: 4, word: '', suggestions: [] });
    stops.forEach((stop) => stop());
    await rightClick();
    expect(first).toHaveBeenCalledTimes(1);
  });
});
