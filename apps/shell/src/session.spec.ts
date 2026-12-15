import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PROJECT_OPERATION_NAMES, ProjectService, createMemoryStore, type OpenedProject, type ProjectStore } from '@wyon/core';
import { createApi } from './bridge';
import { CHANNELS, operationChannel } from './channels';
import { registerProjectIpc, type IpcRegistry } from './session';

/** A fake ipcMain wired straight to a fake ipcRenderer: calls go through the registered handlers. */
function wire(dialogs: { next: string | null }, storeFor?: (folder: string) => ProjectStore) {
  const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>();
  const ipc: IpcRegistry = { handle: (channel, listener) => void handlers.set(channel, listener) };
  registerProjectIpc({ ipc, dialogs: { chooseFolder: async () => dialogs.next }, ...(storeFor ? { storeFor } : {}) });
  const invoke = async (channel: string, ...args: unknown[]): Promise<unknown> => {
    const handler = handlers.get(channel);
    if (!handler) throw new Error(`no handler for ${channel}`);
    return handler({}, ...JSON.parse(JSON.stringify(args))); // what crosses the process boundary is plain data
  };
  return { handlers, api: createApi(invoke) };
}

function memoryFolders() {
  const stores = new Map<string, ReturnType<typeof createMemoryStore>>();
  return { stores, storeFor: (folder: string) => stores.get(folder) ?? stores.set(folder, createMemoryStore()).get(folder)! };
}

describe('project IPC (the shell side of WyonApi)', () => {
  it('registers a channel for the three session calls and every operation, nothing else', () => {
    const { handlers } = wire({ next: null });
    expect([...handlers.keys()].sort()).toEqual(
      [CHANNELS.openProject, CHANNELS.createProject, CHANNELS.closeProject, ...PROJECT_OPERATION_NAMES.map(operationChannel)].sort(),
    );
  });

  it('exposes exactly the contract: session calls plus every operation', () => {
    const { api } = wire({ next: null });
    expect(Object.keys(api).sort()).toEqual([...PROJECT_OPERATION_NAMES, 'openProject', 'createProject', 'closeProject'].sort());
  });

  it('refuses every operation while no project is open', async () => {
    const { api } = wire({ next: null });
    await expect(api.listSheets()).rejects.toMatchObject({ code: 'not-a-project', message: 'no project is open' });
    await expect(api.captureNote()).rejects.toThrow(/no project is open/);
  });

  it('a cancelled dialog opens and creates nothing', async () => {
    const { api } = wire({ next: null });
    expect(await api.openProject()).toBeNull();
    expect(await api.createProject({ title: 'x' })).toBeNull();
    await expect(api.getMeta()).rejects.toThrow(/no project is open/);
  });

  it('creates a project in the chosen folder, opens it, and serves operations on it', async () => {
    const folders = memoryFolders();
    const dialogs = { next: '/books/novel' as string | null };
    const { api } = wire(dialogs, folders.storeFor);
    const opened = (await api.createProject({ title: 'Novel', language: 'en-GB' })) as OpenedProject;
    expect(opened).toMatchObject({ folder: '/books/novel', meta: { title: 'Novel', language: 'en-GB' }, sheets: 0, problems: [] });
    expect(folders.stores.get('/books/novel')!.files.has('wyon.yaml')).toBe(true);

    const sheet = await api.createSheet({ type: 'character', title: 'Marie' });
    expect((await api.listSheets()).map((s) => s.id)).toEqual([sheet.id]);
    const text = await api.createText({ title: 'Chapter' });
    expect(await api.saveText(text.id, 'Prose')).toEqual({ changed: true });
    const note = await api.captureNote('Captured');
    expect(await api.inboxCount()).toBe(1);
    expect(await api.classifyNote(note.id, { kind: 'sheet', type: 'idea' })).toMatchObject({ kind: 'sheet', noteKept: false });
    expect((await api.check()).problems).toEqual([]);
    expect((await api.getPlan()).items).toMatchObject([{ kind: 'text', title: 'Chapter' }]);
  });

  it('opens an existing project and returns its consistency report without blocking', async () => {
    const folders = memoryFolders();
    const store = folders.storeFor('/p');
    const created = await ProjectService.create(store, { title: 'Old' });
    await created.createSheet({ type: 'idea', title: 'A' });
    store.files.set('fiches/bad.md', 'garbage');
    const { api } = wire({ next: '/p' }, folders.storeFor);
    const opened = (await api.openProject())!;
    expect(opened).toMatchObject({ folder: '/p', sheets: 1, unreadable: [{ path: 'fiches/bad.md' }] });
    expect(opened.problems.map((p) => p.kind)).toEqual(['unreadable-file']);
  });

  it('refuses a folder that is not a project, and keeps the previously open project', async () => {
    const folders = memoryFolders();
    await ProjectService.create(folders.storeFor('/good'), { title: 'Good' });
    folders.storeFor('/empty');
    const dialogs = { next: '/good' as string | null };
    const { api } = wire(dialogs, folders.storeFor);
    await api.openProject();
    dialogs.next = '/empty';
    await expect(api.openProject()).rejects.toMatchObject({ code: 'not-a-project' });
    expect((await api.getMeta()).title).toBe('Good');
  });

  it('refuses to create a project over an existing one', async () => {
    const folders = memoryFolders();
    await ProjectService.create(folders.storeFor('/p'), { title: 'Existing' });
    const { api } = wire({ next: '/p' }, folders.storeFor);
    await expect(api.createProject({ title: 'Other' })).rejects.toMatchObject({ code: 'project-exists' });
    expect(folders.stores.get('/p')!.files.get('wyon.yaml')).toContain('Existing');
  });

  it('closing forgets the project', async () => {
    const folders = memoryFolders();
    const { api } = wire({ next: '/p' }, folders.storeFor);
    await api.createProject({ title: 'T' });
    await api.closeProject();
    await expect(api.listSheets()).rejects.toThrow(/no project is open/);
  });

  it('switching projects serves the new one', async () => {
    const folders = memoryFolders();
    const dialogs = { next: '/one' as string | null };
    const { api } = wire(dialogs, folders.storeFor);
    await api.createProject({ title: 'One' });
    await api.createSheet({ type: 'idea', title: 'In one' });
    dialogs.next = '/two';
    await api.createProject({ title: 'Two' });
    expect(await api.listSheets()).toEqual([]);
    expect((await api.getMeta()).title).toBe('Two');
  });

  it('passes errors with their message through', async () => {
    const folders = memoryFolders();
    const { api } = wire({ next: '/p' }, folders.storeFor);
    await api.createProject({ title: 'T' });
    await expect(api.getSheet('nope')).rejects.toThrow(/no sheet nope/);
    await expect(api.createSheet({ type: 'place', fields: { colour: 'red' } })).rejects.toThrow(/not a field of a place/);
  });

  it('works end to end on a real folder through the same wiring', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'wyon-session-'));
    const { api } = wire({ next: dir });
    await api.createProject({ title: 'Real' });
    const sheet = await api.createSheet({ type: 'place', title: 'Lyon' });
    expect(await readFile(join(dir, 'fiches', 'lyon.md'), 'utf8')).toContain(`id: ${sheet.id}`);
    expect((await api.check()).problems).toEqual([]);
  });
});
