import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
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
import type { SpellSession } from './spelling';
import { fakeSpellSession } from './spelling.fake';
import { registerProjectIpc, type Dialogs, type IpcRegistry, type WindowHost, type WindowPort } from './session';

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

/** A fake window host: `open()` hands out ids 2, 3, ... and records what it was asked. */
function fakeHost(): WindowHost & { opened: number[]; focused: number[] } {
  const opened: number[] = [];
  const focused: number[] = [];
  return {
    opened,
    focused,
    open() {
      const id = opened.length + 2;
      opened.push(id);
      return id;
    },
    focus: (id) => void focused.push(id),
  };
}

/** The window the plain `api` speaks for. */
const MAIN_WINDOW = 1;

/** A fake ipcMain wired straight to a fake ipcRenderer: calls go through the registered handlers. */
function wire(answers: Partial<Answers> | { next: string | null }, storeFor?: (folder: string) => ProjectStore, extras: { files?: FileAccess; config?: ReturnType<typeof createMemoryStore>; window?: WindowPort; folderExists?: (folder: string) => Promise<boolean>; host?: WindowHost; spellSession?: SpellSession } = {}) {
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
  const host = fakeHost();
  const session = registerProjectIpc({
    ipc,
    host: extras.host ?? host,
    dialogs: fakeDialogs,
    app,
    exchange,
    appVersion: '0.1.0',
    pdf: { print: async (html) => (printed.push(html), PDF_BYTES) },
    ...(storeFor ? { storeFor } : {}),
    ...(extras.files ? { files: extras.files } : {}),
    ...(extras.window ? { window: extras.window } : {}),
    ...(extras.spellSession ? { spellSession: extras.spellSession } : {}),
  });
  /** The api as one window sees it: the handlers learn which window calls from the event. */
  /** The misspellings each window was asked to replace. */
  const replaced: [number, string][] = [];
  const apiFor = (windowId: number) =>
    createApi(
      async (channel: string, ...args: unknown[]): Promise<unknown> => {
        const handler = handlers.get(channel);
        if (!handler) throw new Error(`no handler for ${channel}`);
        const sender = { id: windowId, replaceMisspelling: (word: string) => void replaced.push([windowId, word]) };
        return handler({ sender }, ...JSON.parse(JSON.stringify(args))); // what crosses the process boundary is plain data
      },
      () => () => undefined,
    );
  return { handlers, api: apiFor(MAIN_WINDOW), apiFor, answers: dialogs, printed, seen, config, host, session, replaced };
}

function memoryFolders() {
  const stores = new Map<string, ReturnType<typeof createMemoryStore>>();
  return { stores, storeFor: (folder: string) => stores.get(folder) ?? stores.set(folder, createMemoryStore()).get(folder)! };
}

describe('project IPC (the shell side of WyonApi)', () => {
  it('registers a channel for the three session calls and every operation, nothing else', () => {
    const { handlers } = wire({ next: null });
    // `contextMenu` and `dictionaryReady` go the other way: the main process sends them to the window
    const sent: string[] = [CHANNELS.contextMenu, CHANNELS.dictionaryReady];
    expect([...handlers.keys()].sort()).toEqual(
      [...Object.values(CHANNELS).filter((channel) => !sent.includes(channel)), ...PROJECT_OPERATION_NAMES.map(operationChannel), ...APP_OPERATION_NAMES.map(appChannel)].sort(),
    );
  });

  it('exposes exactly the contract: session calls plus every operation', () => {
    const { api } = wire({ next: null });
    expect(Object.keys(api).sort()).toEqual(
      [...PROJECT_OPERATION_NAMES, ...APP_OPERATION_NAMES, 'openProject', 'createProject', 'openExistingProject', 'openRecentProject', 'resolvePendingOpen', 'getOpenedProject', 'closeProject', 'exportProject', 'importWord', 'onContextMenu', 'replaceMisspelling', 'addWord'].sort(),
    );
  });

  it('subscribes to the right clicks sent by the main process', () => {
    const stop = vi.fn();
    let send: (payload: unknown) => void = () => undefined;
    const listen = vi.fn((_channel: string, listener: (payload: unknown) => void) => ((send = listener), stop));
    const received = vi.fn();
    const off = createApi(async () => undefined, listen).onContextMenu(received);
    expect(listen.mock.calls[0]![0]).toBe(CHANNELS.contextMenu);
    send({ x: 1, y: 2, word: 'helo', suggestions: [] });
    expect(received).toHaveBeenCalledWith({ x: 1, y: 2, word: 'helo', suggestions: [] });
    off();
    expect(stop).toHaveBeenCalled();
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

  it('installs the AI skills on creation and on opening', async () => {
    const folder = join(await mkdtemp(join(tmpdir(), 'wyon-skills-')), 'novel');
    const dialogs = { next: folder as string | null };
    const { api } = wire(dialogs);
    await api.createProject({ title: 'Novel' });
    const skill = join(folder, '.claude/skills/wyon-create-blank-sheet/SKILL.md');
    expect(await readFile(skill, 'utf8')).toContain('wyon-create-blank-sheet');

    expect(await readFile(join(folder, 'CLAUDE.md'), 'utf8')).toContain('wyon-explore-project');

    await api.closeProject();
    await rm(join(folder, '.agents'), { recursive: true });
    await api.openProject();
    expect(await readFile(skill, 'utf8')).toContain('wyon-create-blank-sheet');
    await rm(dirname(folder), { recursive: true });
  });

  it('opens a project that cannot take the AI skills', async () => {
    const folders = memoryFolders();
    const store = folders.storeFor('/p');
    await ProjectService.create(store, { title: 'Read only' });
    const write = store.write.bind(store);
    store.write = async (path, content) => {
      if (path.startsWith('.agents/')) throw new Error('EROFS');
      await write(path, content);
    };
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { api } = wire({ next: '/p' }, folders.storeFor);
    expect(await api.openProject()).toMatchObject({ kind: 'opened' });
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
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
    const opened = ((await api.openProject()) as { project: OpenedProject }).project;
    expect(opened.adopted).toBe(1);
    expect(opened.sheets).toBe(1);
    expect((await api.listSheets())[0]).toMatchObject({ type: 'idea', title: 'A forgotten thought' });
    expect(await api.getOpenedProject()).not.toHaveProperty('adopted'); // a reload does not announce it again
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

  it.each([
    ['/p', false],
    ['/p/notes', true],
    ['/p/a/b/c', true],
  ])('creates nothing in %s and reports the project already there', async (chosen, nested) => {
    // the shell resolves folders: on Windows that adds a drive and turns the slashes
    const root = resolve('/p');
    const folder = resolve(chosen);
    const folders = memoryFolders();
    await ProjectService.create(folders.storeFor(root), { title: 'Existing' });
    const { api } = wire({ next: folder }, folders.storeFor);
    expect(await api.createProject({ title: 'Other' })).toEqual({ kind: 'exists', folder: root, nested });
    expect(folders.stores.get(root)!.files.get('wyon.yaml')).toContain('Existing');
    if (nested) expect(folders.stores.get(folder)!.files.size).toBe(0);
    await expect(api.getMeta()).rejects.toThrow(/no project is open/);
    expect(await api.openExistingProject()).toMatchObject({ kind: 'opened', project: { folder: root } });
    expect((await api.getMeta()).title).toBe('Existing');
  });

  it('opens an existing project only right after a creation found it', async () => {
    const folders = memoryFolders();
    await ProjectService.create(folders.storeFor(resolve('/p')), { title: 'Existing' });
    const dialogs = { next: resolve('/p') as string | null };
    const { api } = wire(dialogs, folders.storeFor);
    await expect(api.openExistingProject()).rejects.toMatchObject({ code: 'invalid' });
    await api.createProject({ title: 'Other' });
    dialogs.next = null;
    await api.createProject({ title: 'Other' }); // a new attempt forgets the previous answer
    await expect(api.openExistingProject()).rejects.toMatchObject({ code: 'invalid' });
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
    await api.updateSettings({ openTarget: 'same-window' }); // otherwise the second project would ask where to go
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
    await api.updateSettings({ openTarget: 'same-window' });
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
    const wired = wire({ next: null }, folders.storeFor, { window: { projectChanged: (_windowId, folder) => void changes.push(folder) } });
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

describe('one project per window', () => {
  const SECOND_WINDOW = 7;

  async function twoWindows() {
    const folders = memoryFolders();
    const wired = wire({ next: null }, folders.storeFor);
    const second = wired.apiFor(SECOND_WINDOW);
    return { ...wired, second, folders };
  }

  /** Creates a project in `api`'s window. */
  async function create(wired: { answers: { next: string | null } }, api: ReturnType<typeof createApi>, folder: string, title: string) {
    wired.answers.next = folder;
    return api.createProject({ title, language: 'fr' });
  }

  it('keeps the project of each window apart', async () => {
    const wired = await twoWindows();
    await create(wired, wired.api, '/books/a', 'A');
    await create(wired, wired.second, '/books/b', 'B');
    expect((await wired.api.getMeta()).title).toBe('A');
    expect((await wired.second.getMeta()).title).toBe('B');
    await wired.api.createSheet({ type: 'character', title: 'Marie' });
    expect(await wired.api.listSheets()).toHaveLength(1);
    expect(await wired.second.listSheets()).toHaveLength(0);
  });

  it('closing the project of one window leaves the other one open', async () => {
    const wired = await twoWindows();
    await create(wired, wired.api, '/books/a', 'A');
    await create(wired, wired.second, '/books/b', 'B');
    await wired.api.closeProject();
    await expect(wired.api.getMeta()).rejects.toThrow(/no project is open/);
    expect((await wired.second.getMeta()).title).toBe('B');
  });

  it('refuses a call that does not say which window it comes from', async () => {
    const { handlers } = wire({ next: null });
    expect(() => handlers.get(operationChannel('getMeta'))!({})).toThrow(expect.objectContaining({ code: 'invalid' }));
  });

  it('raises the window that already shows the folder, without a popup and without touching the caller', async () => {
    const wired = await twoWindows();
    await create(wired, wired.api, '/books/a', 'A');
    await create(wired, wired.second, '/books/b', 'B');
    wired.answers.next = '/books/a';
    expect(await wired.second.openProject()).toEqual({ kind: 'elsewhere' });
    expect(wired.host.focused).toEqual([MAIN_WINDOW]);
    expect((await wired.second.getMeta()).title).toBe('B');
  });

  it('compares folders by resolved path', async () => {
    const wired = await twoWindows();
    await create(wired, wired.api, '/books/a', 'A');
    wired.answers.next = '/books/x/../a';
    expect(await wired.second.openProject()).toEqual({ kind: 'elsewhere' });
    expect(wired.host.focused).toEqual([MAIN_WINDOW]);
  });

  it('opens a recent project that another window shows by raising that window', async () => {
    const wired = await twoWindows();
    await create(wired, wired.api, '/books/a', 'A');
    expect(await wired.second.openRecentProject('/books/a')).toEqual({ kind: 'elsewhere' });
    expect(wired.host.focused).toEqual([MAIN_WINDOW]);
  });

  it('opens directly in a window that has no project, whatever the openTarget setting', async () => {
    const wired = await twoWindows();
    await wired.api.updateSettings({ openTarget: 'new-window' });
    await create(wired, wired.api, '/books/a', 'A');
    expect(wired.host.opened).toEqual([]);
  });

  it('reopening the project a window already shows does not ask', async () => {
    const wired = await twoWindows();
    await create(wired, wired.api, '/books/a', 'A');
    wired.answers.next = '/books/a';
    expect(await wired.api.openProject()).toMatchObject({ kind: 'opened' });
  });

  describe('a window that already has a project opens another one', () => {
    it('asks where to open it, and keeps the project open until the answer', async () => {
      const wired = await askingForB();
      expect((await wired.api.getMeta()).title).toBe('A');
      expect(wired.host.opened).toEqual([]);
    });

    it('opens it in this window when asked to', async () => {
      const wired = await askingForB();
      expect(await wired.api.resolvePendingOpen('same-window')).toMatchObject({ kind: 'opened', project: { folder: '/books/b' } });
      expect((await wired.api.getMeta()).title).toBe('B');
      expect(wired.host.opened).toEqual([]);
    });

    it('opens it in a new window when asked to, which finds it with getOpenedProject', async () => {
      const wired = await askingForB();
      expect(await wired.api.resolvePendingOpen('new-window')).toEqual({ kind: 'elsewhere' });
      expect(wired.host.opened).toEqual([2]);
      expect((await wired.api.getMeta()).title).toBe('A');
      const fresh = wired.apiFor(2);
      expect(await fresh.getOpenedProject()).toMatchObject({ folder: '/books/b', meta: { title: 'B' } });
      expect((await fresh.getMeta()).title).toBe('B');
    });

    it('opens nothing on cancel, and nothing stays pending', async () => {
      const wired = await askingForB();
      expect(await wired.api.resolvePendingOpen('cancel')).toBeNull();
      expect((await wired.api.getMeta()).title).toBe('A');
      await expect(wired.api.resolvePendingOpen('same-window')).rejects.toMatchObject({ code: 'invalid' });
    });

    it('refuses to resolve when nothing is pending, or with an unknown target', async () => {
      const wired = await twoWindows();
      await expect(wired.api.resolvePendingOpen('same-window')).rejects.toMatchObject({ code: 'invalid', message: 'no open is pending' });
      const asking = await askingForB();
      await expect(asking.api.resolvePendingOpen('elsewhere' as never)).rejects.toMatchObject({ code: 'invalid' });
    });

    it('keeps the pending open of each window apart', async () => {
      const wired = await askingForB();
      await expect(wired.second.resolvePendingOpen('same-window')).rejects.toMatchObject({ code: 'invalid' });
      expect(await wired.api.resolvePendingOpen('same-window')).toMatchObject({ kind: 'opened' });
    });

    it('a new open replaces the pending one', async () => {
      const wired = await askingForB();
      await seed(wired, '/books/c', 'C');
      wired.answers.next = '/books/c';
      expect(await wired.api.openProject()).toEqual({ kind: 'ask', title: 'C' });
      expect(await wired.api.resolvePendingOpen('same-window')).toMatchObject({ project: { folder: '/books/c' } });
    });

    it('raises the window that opened the pending folder in the meantime', async () => {
      const wired = await askingForB();
      wired.answers.next = '/books/b';
      expect(await wired.second.openProject()).toMatchObject({ kind: 'opened' });
      expect(await wired.api.resolvePendingOpen('new-window')).toEqual({ kind: 'elsewhere' });
      expect(wired.host.focused).toEqual([SECOND_WINDOW]);
      expect(wired.host.opened).toEqual([]);
    });

    it('applies the openTarget setting without asking', async () => {
      const same = await askingForB();
      await same.api.updateSettings({ openTarget: 'same-window' });
      same.answers.next = '/books/b';
      expect(await same.api.openProject()).toMatchObject({ kind: 'opened', project: { folder: '/books/b' } });

      const apart = await askingForB();
      await apart.api.updateSettings({ openTarget: 'new-window' });
      apart.answers.next = '/books/b';
      expect(await apart.api.openProject()).toEqual({ kind: 'elsewhere' });
      expect(apart.host.opened).toEqual([2]);
      expect((await apart.apiFor(2).getOpenedProject())?.folder).toBe('/books/b');
    });

    async function seed(wired: Awaited<ReturnType<typeof twoWindows>>, folder: string, title: string) {
      // a project created from a third window, then closed: it stays on disk but is open nowhere
      const other = wired.apiFor(99);
      await create(wired, other, folder, title);
      await other.closeProject();
    }

    async function askingForB() {
      const wired = await twoWindows();
      await create(wired, wired.api, '/books/a', 'A');
      await seed(wired, '/books/b', 'B');
      wired.answers.next = '/books/b';
      expect(await wired.api.openProject()).toEqual({ kind: 'ask', title: 'B' });
      return wired;
    }
  });

  it('tells the window port which window changed project', async () => {
    const changes: [number, string | null][] = [];
    const folders = memoryFolders();
    const wired = wire({ next: null }, folders.storeFor, { window: { projectChanged: (id, folder) => void changes.push([id, folder]) } });
    const second = wired.apiFor(SECOND_WINDOW);
    await create(wired, second, '/books/a', 'A');
    await second.closeProject();
    expect(changes).toEqual([[SECOND_WINDOW, '/books/a'], [SECOND_WINDOW, null]]);
  });

  it('release frees the folder and the pending open of a closed window', async () => {
    const wired = await twoWindows();
    await create(wired, wired.api, '/books/a', 'A');
    wired.session.release(MAIN_WINDOW);
    await expect(wired.api.getMeta()).rejects.toThrow(/no project is open/);
    wired.answers.next = '/books/a';
    expect(await wired.second.openProject()).toMatchObject({ kind: 'opened' });
    expect(wired.host.focused).toEqual([]);
  });

  it('getOpenedProject is null for a window without a project', async () => {
    const wired = await twoWindows();
    expect(await wired.api.getOpenedProject()).toBeNull();
    await create(wired, wired.api, '/books/a', 'A');
    expect(await wired.api.getOpenedProject()).toMatchObject({ folder: '/books/a', meta: { title: 'A' } });
    expect(await wired.second.getOpenedProject()).toBeNull();
  });
});

describe('spell checker', () => {
  const SECOND_WINDOW = 7;

  async function spelled() {
    const folders = memoryFolders();
    const spell = fakeSpellSession();
    const config = createMemoryStore();
    await config.write('dictionary.txt', 'Wyon\n');
    const wired = wire({ next: null }, folders.storeFor, { spellSession: spell.session, config });
    const create = async (windowId: number, folder: string, language: string, word: string) => {
      wired.answers.next = folder;
      await folders.storeFor(folder).write('dictionary.txt', `${word}\n`);
      await wired.apiFor(windowId).createProject({ title: folder, language });
    };
    const applied = () => ({ language: spell.languages.at(-1)?.[0], words: spell.words() });
    return { ...wired, spell, create, applied };
  }

  it('uses the interface language and the global words on the home screen', async () => {
    const { session, applied, api } = await spelled();
    await session.resyncSpelling();
    expect(applied()).toEqual({ language: 'fr', words: ['Wyon'] });
    await api.updateSettings({ language: 'en-US' });
    await vi.waitFor(() => expect(applied()).toEqual({ language: 'en-US', words: ['Wyon'] }));
  });

  it('follows the focused window', async () => {
    const { session, create, applied } = await spelled();
    await create(MAIN_WINDOW, '/books/a', 'en-GB', 'Aslan');
    await create(SECOND_WINDOW, '/books/b', 'en-US', 'Bilbo');
    await session.focus(MAIN_WINDOW);
    expect(applied()).toEqual({ language: 'en-GB', words: ['Aslan', 'Wyon'] });
    await session.focus(SECOND_WINDOW);
    expect(applied()).toEqual({ language: 'en-US', words: ['Bilbo', 'Wyon'] });
  });

  it('follows opening, a change of language and closing in the focused window', async () => {
    const { session, api, create, applied } = await spelled();
    await session.focus(MAIN_WINDOW);
    await create(MAIN_WINDOW, '/books/a', 'en-GB', 'Aslan');
    await vi.waitFor(() => expect(applied()).toEqual({ language: 'en-GB', words: ['Aslan', 'Wyon'] }));
    await api.updateProjectSettings({ language: 'en-US' });
    await vi.waitFor(() => expect(applied().language).toBe('en-US'));
    await api.updateMeta({ language: 'en-GB' });
    await vi.waitFor(() => expect(applied().language).toBe('en-GB'));
    await api.closeProject();
    await vi.waitFor(() => expect(applied()).toEqual({ language: 'fr', words: ['Wyon'] }));
  });

  it('goes back to the home state when the focused window is closed', async () => {
    const { session, create, applied } = await spelled();
    await create(MAIN_WINDOW, '/books/a', 'en-GB', 'Aslan');
    await session.focus(MAIN_WINDOW);
    session.release(MAIN_WINDOW);
    await vi.waitFor(() => expect(applied()).toEqual({ language: 'fr', words: ['Wyon'] }));
  });

  it('adds a word to the dictionary of the calling window project or to the global one, and applies it', async () => {
    const { session, create, applied, api, config } = await spelled();
    await create(MAIN_WINDOW, '/books/a', 'fr', 'Aslan');
    await session.focus(MAIN_WINDOW);
    await api.addWord('Gandalf', 'project');
    expect(applied().words).toEqual(['Aslan', 'Gandalf', 'Wyon']);
    expect(await api.getMeta()).toBeDefined();
    await api.addWord('Frodon', 'global');
    expect(applied().words).toEqual(['Aslan', 'Frodon', 'Gandalf', 'Wyon']);
    expect(await config.read('dictionary.txt')).toBe('Frodon\nWyon\n');
  });

  it('refuses a project word without a project, and a wrong word or scope', async () => {
    const { api } = await spelled();
    await expect(api.addWord('Gandalf', 'project')).rejects.toThrow(/no project is open/);
    await expect(api.addWord('Gandalf', 'elsewhere' as 'global')).rejects.toThrow(/scope/);
    await expect(api.addWord(3 as unknown as string, 'global')).rejects.toThrow(/scope/);
    await expect(api.addWord('  ', 'global')).rejects.toMatchObject({ code: 'invalid' });
  });

  it('replaces the misspelled word in the calling window', async () => {
    const { api, apiFor, replaced } = await spelled();
    await api.replaceMisspelling('hello');
    await apiFor(SECOND_WINDOW).replaceMisspelling('halo');
    expect(replaced).toEqual([[MAIN_WINDOW, 'hello'], [SECOND_WINDOW, 'halo']]);
    await expect(api.replaceMisspelling(3 as unknown as string)).rejects.toThrow(/string/);
  });

  it('picks up a word added to a dictionary when asked to sync again', async () => {
    const { session, create, applied, config } = await spelled();
    await create(MAIN_WINDOW, '/books/a', 'fr', 'Aslan');
    await session.focus(MAIN_WINDOW);
    await config.write('dictionary.txt', 'Gandalf\nWyon\n');
    await session.resyncSpelling();
    expect(applied().words).toEqual(['Aslan', 'Gandalf', 'Wyon']);
  });
});
