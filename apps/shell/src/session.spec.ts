import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import * as exchange from '@wyon/exchange';
import {
  APP_OPERATION_NAMES,
  AppService,
  PROJECT_OPERATION_NAMES,
  ProjectService,
  createMemoryStore,
  type ExportFormat,
  type OpenedProject,
  type ProjectStore,
} from '@wyon/core';
import { addComment, load, save, trackReplace } from '../../../packages/exchange/test/reviewer-sim';
import { createApi } from './bridge';
import { CHANNELS, appChannel, operationChannel } from './channels';
import type { FileAccess } from './files';
import { registerProjectIpc, type Dialogs, type IpcRegistry, type WindowPort } from './session';

/** Everything the dialogs will answer next. */
interface Answers {
  next: string | null;
  save: string | null;
  open: string | null;
}

export function fakeFiles(): FileAccess & { written: Map<string, string | Uint8Array>; readable: Map<string, Uint8Array> } {
  const written = new Map<string, string | Uint8Array>();
  const readable = new Map<string, Uint8Array>();
  return {
    written,
    readable,
    async writeFile(path, data) {
      written.set(path, data);
    },
    async readFile(path) {
      const data = readable.get(path);
      if (!data) throw new Error(`no such file: ${path}`);
      return data;
    },
  };
}

const PDF_BYTES = new Uint8Array([37, 80, 68, 70]);

/** A fake ipcMain wired straight to a fake ipcRenderer: calls go through the registered handlers. */
function wire(answers: Partial<Answers> | { next: string | null }, storeFor?: (folder: string) => ProjectStore, extras: { files?: FileAccess; config?: ReturnType<typeof createMemoryStore>; window?: WindowPort; folderExists?: (folder: string) => Promise<boolean> } = {}) {
  // the caller keeps the object and changes the answers between calls
  const dialogs = answers as Answers;
  dialogs.next ??= null;
  dialogs.save ??= null;
  dialogs.open ??= null;
  const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>();
  const ipc: IpcRegistry = { handle: (channel, listener) => void handlers.set(channel, listener) };
  const config = (extras.config ?? createMemoryStore()) as ReturnType<typeof createMemoryStore>;
  const app = new AppService({ ...(extras.folderExists ? { folderExists: extras.folderExists } : {}), config, languages: { folders: async () => ['fr'], readFile: async (_f, file) => (file === 'language.yaml' ? 'code: fr\nname: Français\ninterface: true\nwork: true\n' : file === 'ui.json' ? '{"menu.file":"Fichier"}' : null) } });
  const printed: string[] = [];
  const seen: { chooseSaveFile: { defaultName: string; format: ExportFormat }[] } = { chooseSaveFile: [] };
  const fakeDialogs: Dialogs = {
    chooseFolder: async () => dialogs.next,
    chooseSaveFile: async (options) => {
      seen.chooseSaveFile.push(options);
      return dialogs.save;
    },
    chooseOpenFile: async () => dialogs.open,
  };
  registerProjectIpc({
    ipc,
    dialogs: fakeDialogs,
    app,
    exchange,
    pdf: { print: async (html) => (printed.push(html), PDF_BYTES) },
    ...(storeFor ? { storeFor } : {}),
    ...(extras.files ? { files: extras.files } : {}),
    ...(extras.window ? { window: extras.window } : {}),
  });
  const invoke = async (channel: string, ...args: unknown[]): Promise<unknown> => {
    const handler = handlers.get(channel);
    if (!handler) throw new Error(`no handler for ${channel}`);
    return handler({}, ...JSON.parse(JSON.stringify(args))); // what crosses the process boundary is plain data
  };
  return { handlers, api: createApi(invoke), answers: dialogs, printed, seen, config };
}

function memoryFolders() {
  const stores = new Map<string, ReturnType<typeof createMemoryStore>>();
  return { stores, storeFor: (folder: string) => stores.get(folder) ?? stores.set(folder, createMemoryStore()).get(folder)! };
}

describe('project IPC (the shell side of WyonApi)', () => {
  it('registers a channel for the three session calls and every operation, nothing else', () => {
    const { handlers } = wire({ next: null });
    expect([...handlers.keys()].sort()).toEqual(
      [...Object.values(CHANNELS), ...PROJECT_OPERATION_NAMES.map(operationChannel), ...APP_OPERATION_NAMES.map(appChannel)].sort(),
    );
  });

  it('exposes exactly the contract: session calls plus every operation', () => {
    const { api } = wire({ next: null });
    expect(Object.keys(api).sort()).toEqual(
      [...PROJECT_OPERATION_NAMES, ...APP_OPERATION_NAMES, 'openProject', 'createProject', 'openRecentProject', 'resolvePendingOpen', 'getOpenedProject', 'closeProject', 'exportProject', 'importWord'].sort(),
    );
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
    const outcome = await api.createProject({ title: 'Novel', language: 'en-GB' });
    expect(outcome).toMatchObject({ kind: 'opened' });
    const opened = (outcome as { project: OpenedProject }).project;
    expect(opened).toMatchObject({ folder: '/books/novel', meta: { title: 'Novel', language: 'en-GB' }, sheets: 0, problems: [] });
    expect(folders.stores.get('/books/novel')!.files.has('wyon.yaml')).toBe(true);

    const sheet = await api.createSheet({ type: 'character', title: 'Marie' });
    expect((await api.listSheets()).map((s) => s.id)).toEqual([sheet.id]);
    const text = await api.createText({ title: 'Chapter' });
    expect(await api.saveText(text.id, 'Prose')).toEqual({ changed: true });
    const note = await api.captureNote('Captured');
    expect((await api.getNote(note.id)).body).toContain('Captured');
    expect(await api.classifyNote(note.id, { kind: 'sheet', type: 'idea' })).toMatchObject({ kind: 'sheet' });
    await expect(api.getNote(note.id)).rejects.toMatchObject({ code: 'not-found' });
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
    const opened = ((await api.openProject()) as { project: OpenedProject }).project;
    expect(opened).toMatchObject({ folder: '/p', sheets: 1, unreadable: [{ path: 'fiches/bad.md' }] });
    expect(opened.problems.map((p) => p.kind)).toEqual(['unreadable-file']);
  });

  it('reports the notes left in the inbox that became idea sheets while opening', async () => {
    const folders = memoryFolders();
    const store = folders.storeFor('/p');
    const created = await ProjectService.create(store, { title: 'Old' });
    await created.captureNote('A forgotten thought');
    const { api } = wire({ next: '/p' }, folders.storeFor);
    const opened = (await api.openProject())!;
    expect(opened.adopted).toBe(1);
    expect(opened.sheets).toBe(1);
    expect((await api.listSheets())[0]).toMatchObject({ type: 'idea', title: 'A forgotten thought' });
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

  it('refuses to open a project whose migration fails, and keeps the previously open project', async () => {
    const folders = memoryFolders();
    await ProjectService.create(folders.storeFor('/good'), { title: 'Good' });
    // format 0 has no migration step: the upgrade fails and the project is left as it was
    const old = folders.storeFor('/old');
    old.files.set('wyon.yaml', 'format: 0\ntitle: Old\nlanguage: fr\n');
    const dialogs = { next: '/good' as string | null };
    const { api } = wire(dialogs, folders.storeFor);
    await api.openProject();
    dialogs.next = '/old';
    await expect(api.openProject()).rejects.toMatchObject({ code: 'migration-failed' });
    expect(old.files.get('wyon.yaml')).toBe('format: 0\ntitle: Old\nlanguage: fr\n');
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

describe('application operations over IPC', () => {
  it('reads and writes the global settings in the config store', async () => {
    const { api, config } = wire({ next: null });
    expect((await api.getSettings()).language).toBe('fr');
    expect(await api.updateSettings({ language: 'en-GB', versionsKept: 3 })).toMatchObject({ language: 'en-GB', versionsKept: 3 });
    expect(config.files.get('settings.yaml')).toContain('versionsKept: 3');
    await expect(api.updateSettings({ versionsKept: -2 })).rejects.toMatchObject({ code: 'invalid' });
  });

  it('delivers language packs and interface strings', async () => {
    const { api } = wire({ next: null });
    expect((await api.listLanguagePacks()).packs).toMatchObject([{ code: 'fr', name: 'Français', hasUi: true }]);
    expect(await api.getUiStrings('fr')).toEqual({ code: 'fr', strings: { 'menu.file': 'Fichier' } });
    await expect(api.getUiStrings('xx')).rejects.toMatchObject({ code: 'not-found' });
  });

  it('works without a project, and keeps global profiles', async () => {
    const { api, config } = wire({ next: null });
    const [first] = await api.listProfiles();
    expect(first).toBeUndefined(); // the fake pack has no profile
    await api.saveGlobalProfile({ id: 'mine', name: 'Mine', language: 'fr', text: (await import('@wyon/core')).NEUTRAL_TEXT, layout: (await import('@wyon/core')).DEFAULT_LAYOUT, extra: {} });
    expect((await api.listProfiles()).map((e) => e.profile.id)).toEqual(['mine']);
    expect(config.files.has('profiles/mine.yaml')).toBe(true);
  });
});

describe('recent projects', () => {
  it('remembers opened and created projects and reopens only those', async () => {
    const folders = memoryFolders();
    await ProjectService.create(folders.storeFor('/old'), { title: 'Old' });
    const dialogs = { next: '/old' as string | null };
    const { api } = wire(dialogs, folders.storeFor);
    await api.openProject();
    dialogs.next = '/new';
    await api.createProject({ title: 'New' });
    expect((await api.listRecentProjects()).map((r) => [r.folder, r.title])).toEqual([['/new', 'New'], ['/old', 'Old']]);
    const reopened = ((await api.openRecentProject('/old')) as { project: OpenedProject }).project;
    expect(reopened.meta.title).toBe('Old');
    expect((await api.getMeta()).title).toBe('Old');
    expect((await api.listRecentProjects())[0].folder).toBe('/old');
  });

  it('refuses a folder that was never opened, whatever the interface says', async () => {
    const folders = memoryFolders();
    await ProjectService.create(folders.storeFor('/secret'), { title: 'Secret' });
    const { api } = wire({ next: null }, folders.storeFor);
    await expect(api.openRecentProject('/secret')).rejects.toMatchObject({ code: 'invalid' });
    await expect(api.openRecentProject(42 as never)).rejects.toMatchObject({ code: 'invalid' });
    await expect(api.getMeta()).rejects.toThrow(/no project is open/);
  });

  it('refuses to reopen a recent project whose folder was pruned', async () => {
    const folders = memoryFolders();
    const existing = new Set(['/p']);
    const dialogs = { next: '/p' as string | null };
    const { api } = wire(dialogs, folders.storeFor, { folderExists: async (folder) => existing.has(folder) });
    await api.createProject({ title: 'Book' });
    expect((await api.listRecentProjects()).map((r) => r.folder)).toEqual(['/p']);
    existing.delete('/p');
    expect(await api.listRecentProjects()).toEqual([]);
    await expect(api.openRecentProject('/p')).rejects.toMatchObject({ code: 'invalid' });
  });

  it('answers null when a remembered folder is no longer a project', async () => {
    const folders = memoryFolders();
    const dialogs = { next: '/p' as string | null };
    const { api } = wire(dialogs, folders.storeFor);
    await api.createProject({ title: 'Gone' });
    folders.stores.get('/p')!.files.delete('wyon.yaml');
    expect(await api.openRecentProject('/p')).toBeNull();
  });
});

describe('exports through the shell', () => {
  async function bookApi(extra: Partial<Answers> = {}) {
    const files = fakeFiles();
    const folders = memoryFolders();
    const wired = wire({ next: '/book', ...extra }, folders.storeFor, { files });
    await wired.api.createProject({ title: 'My novel', language: 'en-GB' });
    const part = await wired.api.createSection({ title: 'Part one' });
    const text = await wired.api.createText({ title: 'The harbour', parentId: part.id, body: 'Marie walked at dawn, [^n1]counting boats.\n\n[^n1]: Rebuilt in 1953.\n' });
    return { ...wired, files, folders, text };
  }

  it('asks where to save, writes the file and says what it wrote', async () => {
    const { api, files, seen, answers } = await bookApi();
    answers.save = '/home/ann/novel.md';
    const result = await api.exportProject({ format: 'markdown' });
    expect(seen.chooseSaveFile).toEqual([{ defaultName: 'my-novel.md', format: 'markdown' }]);
    expect(result).toEqual({ format: 'markdown', path: '/home/ann/novel.md', bytes: expect.any(Number), texts: 1 });
    const written = files.written.get('/home/ann/novel.md') as string;
    expect(written).toContain('## The harbour');
    expect(written).toContain('[^1]: Rebuilt in 1953.');
    expect(result!.bytes).toBe(new TextEncoder().encode(written).length);
  });

  it('a cancelled dialog writes nothing and keeps no Word snapshot', async () => {
    const { api, files, folders, answers } = await bookApi();
    answers.save = null;
    expect(await api.exportProject({ format: 'docx' })).toBeNull();
    expect(files.written.size).toBe(0);
    expect([...folders.stores.get('/book')!.files.keys()].some((p) => p.startsWith('.exports'))).toBe(false);
  });

  it('writes Word bytes and keeps the snapshot in the project', async () => {
    const { api, files, folders, answers } = await bookApi();
    answers.save = '/out/novel.docx';
    const result = await api.exportProject({ format: 'docx' });
    const bytes = files.written.get('/out/novel.docx') as Uint8Array;
    expect(bytes).toBeInstanceOf(Uint8Array);
    expect(String.fromCharCode(...bytes.slice(0, 2))).toBe('PK');
    expect(result).toMatchObject({ format: 'docx', bytes: bytes.length });
    expect([...folders.stores.get('/book')!.files.keys()].some((p) => /^\.exports\/.+\.yaml$/.test(p))).toBe(true);
  });

  it('prints the PDF page through the renderer and writes its bytes', async () => {
    const { api, files, printed, answers } = await bookApi();
    answers.save = '/out/novel.pdf';
    const result = await api.exportProject({ format: 'pdf', pageSize: 'A5' });
    expect(printed).toHaveLength(1);
    expect(printed[0]).toContain('@page { size: A5;');
    expect(files.written.get('/out/novel.pdf')).toEqual(new Uint8Array([37, 80, 68, 70]));
    expect(result).toMatchObject({ format: 'pdf', bytes: 4 });
  });

  it('writes an ePub', async () => {
    const { api, files, answers } = await bookApi();
    answers.save = '/out/novel.epub';
    await api.exportProject({ format: 'epub' });
    expect(String.fromCharCode(...(files.written.get('/out/novel.epub') as Uint8Array).slice(0, 2))).toBe('PK');
  });

  it('reports a bad request without writing', async () => {
    const { api, files, answers } = await bookApi();
    answers.save = '/out/x.md';
    await expect(api.exportProject({ format: 'markdown', selection: ['nope'] })).rejects.toMatchObject({ code: 'not-found' });
    await expect(api.exportProject({ format: 'rtf' as never })).rejects.toMatchObject({ code: 'invalid' });
    expect(files.written.size).toBe(0);
  });

  it('refuses to export with no project open', async () => {
    const { api } = wire({ next: null });
    await expect(api.exportProject({ format: 'txt' })).rejects.toThrow(/no project is open/);
    await expect(api.importWord()).rejects.toThrow(/no project is open/);
  });
});

describe('Word import through the shell', () => {
  it('reads the chosen file, keeps the feedback and lets the author take it', async () => {
    const files = fakeFiles();
    const folders = memoryFolders();
    const { api, answers } = wire({ next: '/book' }, folders.storeFor, { files });
    await api.createProject({ title: 'My novel' });
    const text = await api.createText({ title: 'The harbour', body: 'The fog lifted slowly and the old lighthouse appeared.\n' });
    answers.save = '/out/novel.docx';
    await api.exportProject({ format: 'docx' });
    const zip = await load(files.written.get('/out/novel.docx') as Uint8Array);
    await trackReplace(zip, 'old lighthouse', 'ancient lighthouse', 'Alice');
    await addComment(zip, 'fog', 'Which fog?', 'Bob');
    files.readable.set('/in/review.docx', await save(zip));

    answers.open = null;
    expect(await api.importWord()).toBeNull();

    answers.open = '/in/review.docx';
    const round = (await api.importWord())!;
    expect(round).toMatchObject({ fileName: 'review.docx', snapshotUsed: true, items: 2, open: 2 });
    expect(round.authors.map((a) => a.name)).toEqual(['Alice', 'Bob']);
    const change = (await api.listFeedback({ type: 'change' }))[0];
    await api.acceptFeedback(change.id);
    expect((await api.getText(text.id)).body).toContain('ancient lighthouse');
    expect(folders.stores.get('/book')!.files.get(`retours/${round.id}.yaml`)).toContain('author: Alice');
  });

  it('reports a file that is not a Word document', async () => {
    const files = fakeFiles();
    const { api, answers } = wire({ next: '/book' }, memoryFolders().storeFor, { files });
    await api.createProject({ title: 'T' });
    files.readable.set('/in/bad.docx', new TextEncoder().encode('not a zip'));
    answers.open = '/in/bad.docx';
    await expect(api.importWord()).rejects.toMatchObject({ code: 'invalid' });
    answers.open = '/in/missing.docx';
    await expect(api.importWord()).rejects.toThrow(/no such file/);
  });
});

describe('window port', () => {
  function watched() {
    const changes: (string | null)[] = [];
    const folders = memoryFolders();
    const wired = wire({ next: null }, folders.storeFor, { window: { projectChanged: (folder) => void changes.push(folder) } });
    return { ...wired, changes, folders };
  }

  it('is told the folder when a project is created', async () => {
    const { api, answers, changes } = watched();
    answers.next = '/books/new';
    await api.createProject({ title: 'Novel', language: 'fr' });
    expect(changes).toEqual(['/books/new']);
  });

  it('is told the folder when a project is opened', async () => {
    const { api, answers, changes, folders } = watched();
    answers.next = '/books/a';
    await api.createProject({ title: 'A', language: 'fr' });
    changes.length = 0;
    answers.next = '/books/a';
    expect(folders.stores.has('/books/a')).toBe(true);
    await api.openProject();
    expect(changes).toEqual(['/books/a']);
  });

  it('is told the folder when a recent project is opened', async () => {
    const { api, answers, changes } = watched();
    answers.next = '/books/a';
    await api.createProject({ title: 'A', language: 'fr' });
    await api.closeProject();
    changes.length = 0;
    await api.openRecentProject('/books/a');
    expect(changes).toEqual(['/books/a']);
  });

  it('is told null when the project is closed', async () => {
    const { api, answers, changes } = watched();
    answers.next = '/books/a';
    await api.createProject({ title: 'A', language: 'fr' });
    await api.closeProject();
    expect(changes).toEqual(['/books/a', null]);
  });

  it('is not told when a dialog is cancelled, and nothing breaks without a port', async () => {
    const { api, changes } = watched();
    expect(await api.openProject()).toBeNull();
    expect(changes).toEqual([]);
    const plain = wire({ next: '/books/b' }, memoryFolders().storeFor);
    await plain.api.createProject({ title: 'B', language: 'fr' });
    await plain.api.closeProject();
  });
});
