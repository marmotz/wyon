import {
  PROJECT_OPERATION_NAMES,
  ProjectService,
  WyonError,
  type CreateProjectInput,
  type OpenedProject,
  type ProjectOps,
  type ProjectStore,
} from '@wyon/core';
import { CHANNELS, operationChannel } from './channels';
import { createFsStore } from './fs-store';

/** The part of `ipcMain` the session uses (replaced by a fake in tests). */
export interface IpcRegistry {
  handle(channel: string, listener: (event: unknown, ...args: unknown[]) => unknown): void;
}

/** The native dialogs the session needs (replaced by a fake in tests). */
export interface Dialogs {
  /** The folder the author picked, or null when the dialog was cancelled. */
  chooseFolder(purpose: 'open' | 'create'): Promise<string | null>;
}

export interface SessionOptions {
  readonly ipc: IpcRegistry;
  readonly dialogs: Dialogs;
  /** Disk access for a project folder. Defaults to the real disk. */
  readonly storeFor?: (folder: string) => ProjectStore;
}

/**
 * The project the shell holds open. The interface never names a folder: it asks the shell to open or
 * create one (the shell shows the dialog), then calls operations that apply to the open project.
 */
export function registerProjectIpc({ ipc, dialogs, storeFor = createFsStore }: SessionOptions): void {
  let current: { folder: string; service: ProjectService } | null = null;

  const opened = async (folder: string, store: ProjectStore): Promise<OpenedProject> => {
    const { service, meta, report } = await ProjectService.open(store);
    current = { folder, service };
    return { folder, meta, ...report };
  };

  ipc.handle(CHANNELS.openProject, async () => {
    const folder = await dialogs.chooseFolder('open');
    return folder === null ? null : opened(folder, storeFor(folder));
  });

  ipc.handle(CHANNELS.createProject, async (_event, input) => {
    const folder = await dialogs.chooseFolder('create');
    if (folder === null) {
      return null;
    }
    const store = storeFor(folder);
    await ProjectService.create(store, input as CreateProjectInput);
    return opened(folder, store);
  });

  ipc.handle(CHANNELS.closeProject, async () => {
    current = null;
  });

  for (const name of PROJECT_OPERATION_NAMES) {
    ipc.handle(operationChannel(name), (_event, ...args) => {
      if (current === null) {
        throw new WyonError('not-a-project', 'no project is open');
      }
      const operation = current.service[name] as (...a: unknown[]) => Promise<unknown>;
      return operation.apply(current.service, args);
    });
  }
}

export type { ProjectOps };
