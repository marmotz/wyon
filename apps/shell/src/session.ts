import {
  APP_OPERATION_NAMES,
  PROJECT_OPERATION_NAMES,
  ProjectService,
  WyonError,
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
  type ProjectDeps,
  type ProjectOps,
  type ProjectStore,
  legacyStatuses,
} from '@wyon/core';
import { basename } from 'node:path';
import { CHANNELS, appChannel, operationChannel } from './channels';
import { createFsStore } from './fs-store';
import { diskFiles, type FileAccess } from './files';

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

/** What the session tells the window about: the project it shows changed (the window keeps one state per project). */
export interface WindowPort {
  /** The folder of the project now open, or null for the home screen. */
  projectChanged(folder: string | null): void;
}

export interface SessionOptions {
  readonly ipc: IpcRegistry;
  readonly dialogs: Dialogs;
  /** Settings, language packs and global profiles. */
  readonly app: AppService;
  /** Format writers and the Word reader. */
  readonly exchange: ExchangeEngine;
  readonly pdf: PdfRenderer;
  /** Disk access for a project folder. Defaults to the real disk. */
  readonly storeFor?: (folder: string) => ProjectStore;
  /** Files outside the project (export target, Word file to read). Defaults to the real disk. */
  readonly files?: FileAccess;
  /** The window that shows the project, told when the open project changes. */
  readonly window?: WindowPort;
}

/** A Word file is read whole into memory: refuse the absurd. */
export const MAX_WORD_BYTES = 200 * 1024 * 1024;

const encoder = new TextEncoder();

/**
 * Registers what the interface can ask. The shell holds the open project: the interface never names a folder,
 * it asks the shell to open or create one (the shell shows the dialog), then calls operations that apply to
 * the open project. Application-level operations (settings, language packs) are always available.
 */
export function registerProjectIpc({ ipc, dialogs, app, exchange, pdf, storeFor = createFsStore, files = diskFiles, window }: SessionOptions): void {
  let current: { folder: string; service: ProjectService } | null = null;

  const deps = (): ProjectDeps => ({
    exchange,
    keepVersions: async () => (await app.getSettings()).versionsKept,
    starterProfile: (language) => app.starterProfile(language),
    // read only: a migration never changes the settings of the application
    migrationData: async () => ({ statuses: legacyStatuses(await app.getSettings()) }),
  });

  const opened = async (folder: string, store: ProjectStore): Promise<OpenedProject> => {
    const { service, meta, report, migrated, adopted } = await ProjectService.open(store, deps());
    current = { folder, service };
    window?.projectChanged(folder);
    await app.rememberProject(folder, meta.title).catch(() => undefined); // the recent list is a convenience
    return { folder, meta, ...report, ...(migrated === undefined ? {} : { migrated }), ...(adopted === undefined ? {} : { adopted }) };
  };

  const openedOutcome = async (folder: string, store: ProjectStore): Promise<OpenOutcome> => ({ kind: 'opened', project: await opened(folder, store) });

  const need = (): ProjectService => {
    if (current === null) {
      throw new WyonError('not-a-project', 'no project is open');
    }
    return current.service;
  };

  ipc.handle(CHANNELS.openProject, async () => {
    const folder = await dialogs.chooseFolder('open');
    return folder === null ? null : openedOutcome(folder, storeFor(folder));
  });

  ipc.handle(CHANNELS.createProject, async (_event, input) => {
    const folder = await dialogs.chooseFolder('create');
    if (folder === null) {
      return null;
    }
    const store = storeFor(folder);
    await ProjectService.create(store, input as CreateProjectInput, deps());
    return openedOutcome(folder, store);
  });

  ipc.handle(CHANNELS.openRecentProject, async (_event, folder) => {
    // only a folder the shell itself remembered: the interface cannot make it open an arbitrary path
    if (typeof folder !== 'string' || !(await app.listRecentProjects()).some((r) => r.folder === folder)) {
      throw new WyonError('invalid', 'not a recent project');
    }
    try {
      return await openedOutcome(folder, storeFor(folder));
    } catch (error) {
      if (error instanceof WyonError && error.code === 'not-a-project') {
        return null;
      }
      throw error;
    }
  });

  // single-window session for now: nothing is ever pending and the window restores nothing
  ipc.handle(CHANNELS.resolvePendingOpen, async () => null);
  ipc.handle(CHANNELS.getOpenedProject, async () => null);

  ipc.handle(CHANNELS.closeProject, async () => {
    current = null;
    window?.projectChanged(null);
  });

  ipc.handle(CHANNELS.exportProject, async (_event, request): Promise<ExportResult | null> => {
    const service = need();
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

  ipc.handle(CHANNELS.importWord, async (): Promise<FeedbackRoundSummary | null> => {
    const service = need();
    const path = await dialogs.chooseOpenFile({ kind: 'word' });
    if (path === null) {
      return null;
    }
    return service.importWordFeedback(await files.readFile(path, MAX_WORD_BYTES), basename(path));
  });

  for (const name of PROJECT_OPERATION_NAMES) {
    ipc.handle(operationChannel(name), (_event, ...args) => {
      const service = need();
      const operation = service[name] as (...a: unknown[]) => Promise<unknown>;
      return operation.apply(service, args);
    });
  }

  for (const name of APP_OPERATION_NAMES) {
    ipc.handle(appChannel(name), (_event, ...args) => {
      const operation = app[name] as (...a: unknown[]) => Promise<unknown>;
      return operation.apply(app, args);
    });
  }
}

export type { ProjectOps };
