import {
  APP_OPERATION_NAMES,
  PROJECT_OPERATION_NAMES,
  META_FILE,
  ProjectService,
  WyonError,
  installAiSkills,
  readAiSkillsManifest,
  EXPORT_FORMATS,
  exportFileName,
  type AppService,
  type CreateProjectInput,
  type ExchangeEngine,
  type ExportFormat,
  type ExportRequest,
  type ExportResult,
  type FeedbackRoundSummary,
  type OpenedProject,
  type OpenOutcome,
  type OpenTarget,
  type ProjectDeps,
  type ProjectOps,
  type ProjectStore,
  legacyStatuses,
} from '@wyon/core';
import { basename, dirname, resolve } from 'node:path';
import { exposeAiGuide } from './agent-guide';
import { CHANNELS, appChannel, operationChannel } from './channels';
import { createFsStore } from './fs-store';
import { diskFiles, type FileAccess } from './files';
import { exposeAiSkills } from './skill-links';
import { createSpelling, type SpellSession } from './spelling';

/** The part of `ipcMain` the session uses (replaced by a fake in tests). */
export interface IpcRegistry {
  handle(channel: string, listener: (event: unknown, ...args: unknown[]) => unknown): void;
}

/** The native dialogs the session needs (replaced by a fake in tests). */
export interface Dialogs {
  /** The folder the author picked, or null when the dialog was cancelled. */
  chooseFolder(purpose: 'open' | 'create'): Promise<string | null>;
  /** Where the author wants an export saved, or null when cancelled. */
  chooseSaveFile(options: { defaultName: string; format: ExportFormat }): Promise<string | null>;
  /** The annotated Word file the author picked, or null when cancelled. */
  chooseOpenFile(options: { kind: 'word' }): Promise<string | null>;
}

/** Turns a printable HTML page into PDF bytes. Electron implements it with `printToPDF`. */
export interface PdfRenderer {
  print(html: string): Promise<Uint8Array>;
}

/** What the session tells a window about: the project it shows changed (the window keeps one state per project). */
export interface WindowPort {
  /** The folder of the project now open in the window `windowId`, or null for the home screen. */
  projectChanged(windowId: number, folder: string | null): void;
}

/** The windows the session can open and raise (replaced by a fake in tests). Ids are the ids of the web contents. */
export interface WindowHost {
  /** Opens a new window and returns its id. */
  open(): number;
  /** Brings a window to the front. */
  focus(id: number): void;
}

/** What `registerProjectIpc` hands back to its caller. */
export interface SessionHandle {
  /** Forgets the project and the pending open of a window that was closed. */
  release(windowId: number): void;
  /** A window took the focus: the spell checker follows it. */
  focus(windowId: number): Promise<void>;
  /** Applies the language and dictionaries of the focused window again (to call after adding a word). */
  resyncSpelling(): Promise<void>;
}

export interface SessionOptions {
  readonly ipc: IpcRegistry;
  readonly dialogs: Dialogs;
  /** Settings, language packs and global profiles. */
  readonly app: AppService;
  /** Format writers and the Word reader. */
  readonly exchange: ExchangeEngine;
  readonly pdf: PdfRenderer;
  /** Version of the application, recorded with the AI skills it installs in a project. */
  readonly appVersion: string;
  /** Disk access for a project folder. Defaults to the real disk. */
  readonly storeFor?: (folder: string) => ProjectStore;
  /** Files outside the project (export target, Word file to read). Defaults to the real disk. */
  readonly files?: FileAccess;
  /** Opens and raises windows. */
  readonly host: WindowHost;
  /** The windows that show the projects, told when the project of one of them changes. */
  readonly window?: WindowPort;
  /** The session whose spell checker follows the focused window. */
  readonly spellSession?: SpellSession;
}

/** A Word file is read whole into memory: refuse the absurd. */
export const MAX_WORD_BYTES = 200 * 1024 * 1024;

const encoder = new TextEncoder();

/** A project read from its folder, not yet shown by any window. */
interface Loaded {
  readonly folder: string;
  readonly service: ProjectService;
  readonly meta: OpenedProject['meta'];
  readonly report: Omit<OpenedProject, 'folder' | 'meta'>;
}

/** The same project without what its opening did (migration, adopted notes): that is told to the author once. */
function quiet(loaded: Loaded): Loaded {
  const { migrated: _migrated, adopted: _adopted, ...report } = loaded.report;
  return { ...loaded, report };
}

/** The id of the window that made an IPC call. */
function senderId(event: unknown): number {
  const id = (event as { sender?: { id?: unknown } } | null)?.sender?.id;
  if (typeof id !== 'number') {
    throw new WyonError('invalid', 'unknown window');
  }
  return id;
}

const OPEN_CHOICES: readonly (OpenTarget | 'cancel')[] = ['same-window', 'new-window', 'cancel'];

/**
 * Registers what the interface can ask. The shell holds one open project per window: the interface never names
 * a folder, it asks the shell to open or create one (the shell shows the dialog), then calls operations that
 * apply to the project of the calling window. A project is open in one window at most. Application-level
 * operations (settings, language packs) are always available.
 */
export function registerProjectIpc({ ipc, dialogs, app, exchange, pdf, appVersion, storeFor = createFsStore, files = diskFiles, host, window, spellSession }: SessionOptions): SessionHandle {
  /** The project of each window, by window id. */
  const sessions = new Map<number, Loaded>();
  /** The project each window waits to place (this window or a new one), by window id. */
  const pending = new Map<number, Loaded>();
  /** The existing project that stopped a creation in each window, by window id. */
  const found = new Map<number, string>();
  /** The window that had the focus last: the spell checker, common to all windows, follows it. */
  let focused: number | undefined;

  const spelling =
    spellSession &&
    createSpelling(spellSession, async () => {
      const shown = focused === undefined ? undefined : sessions.get(focused);
      const global = await app.getDictionary();
      // the home screen checks in the language of the interface
      if (shown === undefined) {
        return { language: (await app.getSettings()).language, words: global };
      }
      const [meta, words] = await Promise.all([shown.service.getMeta(), shown.service.getDictionary()]);
      return { language: meta.language, words: [...global, ...words] };
    });

  const resyncSpelling = (): Promise<void> => spelling?.sync() ?? Promise.resolve();

  const deps = (): ProjectDeps => ({
    exchange,
    keepVersions: async () => (await app.getSettings()).versionsKept,
    starterProfile: (language) => app.starterProfile(language),
    // read only: a migration never changes the settings of the application
    migrationData: async () => ({ statuses: legacyStatuses(await app.getSettings()) }),
  });

  /** Brings the AI skills of a project up to date. A project that cannot take them still opens. */
  const installSkills = async (folder: string, store: ProjectStore): Promise<void> => {
    try {
      const previous = (await readAiSkillsManifest(store))?.files ?? [];
      await installAiSkills(store, appVersion);
      await exposeAiSkills(folder, previous);
      await exposeAiGuide(folder, appVersion);
    } catch (error) {
      console.warn(`cannot install the AI skills in ${folder}`, error);
    }
  };

  const load = async (folder: string): Promise<Loaded> => {
    const store = storeFor(folder);
    const { service, meta, report, migrated, adopted } = await ProjectService.open(store, deps());
    await installSkills(folder, store);
    return { folder, service, meta, report: { ...report, ...(migrated === undefined ? {} : { migrated }), ...(adopted === undefined ? {} : { adopted }) } };
  };

  const toOpened = (loaded: Loaded): OpenedProject => ({ folder: loaded.folder, meta: loaded.meta, ...loaded.report });

  /** Shows a project in a window: it becomes the project of that window. */
  const show = async (windowId: number, loaded: Loaded, delivered = true): Promise<OpenedProject> => {
    sessions.set(windowId, delivered ? quiet(loaded) : loaded);
    window?.projectChanged(windowId, loaded.folder);
    void resyncSpelling();
    await app.rememberProject(loaded.folder, loaded.meta.title).catch(() => undefined); // the recent list is a convenience
    return toOpened(loaded);
  };

  const need = (event: unknown): ProjectService => {
    const session = sessions.get(senderId(event));
    if (session === undefined) {
      throw new WyonError('not-a-project', 'no project is open');
    }
    return session.service;
  };

  /** The window that has this folder open, if any. */
  const windowOf = (folder: string): number | undefined => {
    const wanted = resolve(folder);
    for (const [id, session] of sessions) {
      if (resolve(session.folder) === wanted) {
        return id;
      }
    }
    return undefined;
  };

  /** Opens a project in a brand new window, which finds it with `getOpenedProject`. */
  const showInNewWindow = async (loaded: Loaded): Promise<OpenOutcome> => {
    const id = host.open();
    await show(id, loaded, false); // the new window reads the opening itself
    return { kind: 'elsewhere' };
  };

  /** The folder, or the closest one above it, that already holds a project. */
  const projectAround = async (folder: string): Promise<string | undefined> => {
    for (let dir = resolve(folder); ; dir = dirname(dir)) {
      // a folder above that cannot be read does not forbid creating here
      if (await storeFor(dir).exists(META_FILE).catch(() => false)) {
        return dir;
      }
      if (dirname(dir) === dir) {
        return undefined;
      }
    }
  };

  /** Where a folder the author just chose goes: raise its window, open it here, or ask. */
  const dispatchOpen = async (event: unknown, folder: string): Promise<OpenOutcome> => {
    const id = senderId(event);
    pending.delete(id);
    const owner = windowOf(folder);
    if (owner !== undefined && owner !== id) {
      host.focus(owner);
      return { kind: 'elsewhere' };
    }
    const loaded = await load(folder);
    if (!sessions.has(id) || owner === id) {
      return { kind: 'opened', project: await show(id, loaded) }; // nothing to choose: this window is empty or already shows it
    }
    const target = (await app.getSettings()).openTarget;
    if (target === 'same-window') {
      return { kind: 'opened', project: await show(id, loaded) };
    }
    if (target === 'new-window') {
      return showInNewWindow(loaded);
    }
    pending.set(id, loaded);
    return { kind: 'ask', title: loaded.meta.title };
  };

  ipc.handle(CHANNELS.openProject, async (event) => {
    senderId(event);
    const folder = await dialogs.chooseFolder('open');
    return folder === null ? null : dispatchOpen(event, folder);
  });

  ipc.handle(CHANNELS.createProject, async (event, input) => {
    const id = senderId(event);
    found.delete(id);
    const folder = await dialogs.chooseFolder('create');
    if (folder === null) {
      return null;
    }
    // a project never holds another one
    const existing = await projectAround(folder);
    if (existing !== undefined) {
      found.set(id, existing);
      return { kind: 'exists', folder: existing, nested: existing !== resolve(folder) };
    }
    await ProjectService.create(storeFor(folder), input as CreateProjectInput, deps());
    return dispatchOpen(event, folder);
  });

  ipc.handle(CHANNELS.openExistingProject, async (event) => {
    const id = senderId(event);
    const folder = found.get(id);
    if (folder === undefined) {
      throw new WyonError('invalid', 'no existing project to open');
    }
    found.delete(id);
    return dispatchOpen(event, folder);
  });

  ipc.handle(CHANNELS.openRecentProject, async (event, folder) => {
    senderId(event);
    // only a folder the shell itself remembered: the interface cannot make it open an arbitrary path
    if (typeof folder !== 'string' || !(await app.listRecentProjects()).some((r) => r.folder === folder)) {
      throw new WyonError('invalid', 'not a recent project');
    }
    try {
      return await dispatchOpen(event, folder);
    } catch (error) {
      if (error instanceof WyonError && error.code === 'not-a-project') {
        return null;
      }
      throw error;
    }
  });

  ipc.handle(CHANNELS.resolvePendingOpen, async (event, target): Promise<OpenOutcome | null> => {
    const id = senderId(event);
    if (!OPEN_CHOICES.includes(target as OpenTarget | 'cancel')) {
      throw new WyonError('invalid', `target must be one of: ${OPEN_CHOICES.join(', ')}`);
    }
    const loaded = pending.get(id);
    if (loaded === undefined) {
      throw new WyonError('invalid', 'no open is pending');
    }
    pending.delete(id);
    if (target === 'cancel') {
      return null;
    }
    const owner = windowOf(loaded.folder); // another window may have opened it while the author was choosing
    if (owner !== undefined && owner !== id) {
      host.focus(owner);
      return { kind: 'elsewhere' };
    }
    return target === 'new-window' ? showInNewWindow(loaded) : { kind: 'opened', project: await show(id, loaded) };
  });

  ipc.handle(CHANNELS.getOpenedProject, async (event): Promise<OpenedProject | null> => {
    const id = senderId(event);
    const session = sessions.get(id);
    if (session === undefined) {
      return null;
    }
    sessions.set(id, quiet(session));
    return { ...toOpened(session), meta: await session.service.getMeta() };
  });

  ipc.handle(CHANNELS.closeProject, async (event) => {
    const id = senderId(event);
    sessions.delete(id);
    pending.delete(id);
    found.delete(id);
    window?.projectChanged(id, null);
    void resyncSpelling();
  });

  ipc.handle(CHANNELS.exportProject, async (event, request): Promise<ExportResult | null> => {
    const service = need(event);
    const format = (request as ExportRequest | null)?.format;
    if (!EXPORT_FORMATS.includes(format as ExportFormat)) {
      throw new WyonError('invalid', `format must be one of: ${EXPORT_FORMATS.join(', ')}`);
    }
    const title = (await service.getMeta()).title;
    // ask first: a cancelled dialog must not leave a Word snapshot behind
    const target = await dialogs.chooseSaveFile({ defaultName: exportFileName(title, format as ExportFormat), format: format as ExportFormat });
    if (target === null) {
      return null;
    }
    const artifact = await service.buildExport(request as ExportRequest);
    const data = artifact.renderPdf ? await pdf.print(artifact.content as string) : artifact.content;
    await files.writeFile(target, data);
    return {
      format: artifact.format,
      path: target,
      bytes: typeof data === 'string' ? encoder.encode(data).length : data.length,
      texts: artifact.texts,
    };
  });

  ipc.handle(CHANNELS.importWord, async (event): Promise<FeedbackRoundSummary | null> => {
    const service = need(event);
    const path = await dialogs.chooseOpenFile({ kind: 'word' });
    if (path === null) {
      return null;
    }
    return service.importWordFeedback(await files.readFile(path, MAX_WORD_BYTES), basename(path));
  });

  ipc.handle(CHANNELS.replaceMisspelling, (event, word) => {
    senderId(event);
    if (typeof word !== 'string') {
      throw new WyonError('invalid', 'word must be a string');
    }
    (event as { sender: { replaceMisspelling(text: string): void } }).sender.replaceMisspelling(word);
  });

  ipc.handle(CHANNELS.addWord, async (event, word, scope) => {
    senderId(event);
    if (typeof word !== 'string' || (scope !== 'project' && scope !== 'global')) {
      throw new WyonError('invalid', 'a word and a scope (project or global) are needed');
    }
    await (scope === 'project' ? need(event) : app).addDictionaryWord(word);
    await resyncSpelling();
  });

  for (const name of PROJECT_OPERATION_NAMES) {
    ipc.handle(operationChannel(name), (event, ...args) => {
      const service = need(event);
      const operation = service[name] as (...a: unknown[]) => Promise<unknown>;
      const result = operation.apply(service, args);
      // these two can change the language of the work
      if (name === 'updateProjectSettings' || name === 'updateMeta') {
        return result.finally(() => void resyncSpelling());
      }
      return result;
    });
  }

  for (const name of APP_OPERATION_NAMES) {
    ipc.handle(appChannel(name), (_event, ...args) => {
      const operation = app[name] as (...a: unknown[]) => Promise<unknown>;
      const result = operation.apply(app, args);
      // the language of the interface may have changed
      return name === 'updateSettings' ? result.finally(() => void resyncSpelling()) : result;
    });
  }

  return {
    release(windowId) {
      sessions.delete(windowId);
      pending.delete(windowId);
      found.delete(windowId);
      if (focused === windowId) focused = undefined;
      void resyncSpelling();
    },
    focus(windowId) {
      focused = windowId;
      return resyncSpelling();
    },
    resyncSpelling,
  };
}

export type { ProjectOps };
