import { APP_OPERATION_NAMES, PROJECT_OPERATION_NAMES } from '@wyon/core/operations';
import type { CreateProjectInput, ExportRequest, OpenTarget, WyonApi } from '@wyon/core';
import { CHANNELS, appChannel, operationChannel } from './channels';

/** Builds the API exposed to the interface from a function that calls the main process. */
export function createApi(invoke: (channel: string, ...args: unknown[]) => Promise<unknown>): WyonApi {
  const operations = Object.fromEntries(
    PROJECT_OPERATION_NAMES.map((name) => [name, (...args: unknown[]) => invoke(operationChannel(name), ...args)]),
  );
  const application = Object.fromEntries(APP_OPERATION_NAMES.map((name) => [name, (...args: unknown[]) => invoke(appChannel(name), ...args)]));
  return {
    ...operations,
    ...application,
    openProject: () => invoke(CHANNELS.openProject),
    createProject: (input: CreateProjectInput) => invoke(CHANNELS.createProject, input),
    openExistingProject: () => invoke(CHANNELS.openExistingProject),
    openRecentProject: (folder: string) => invoke(CHANNELS.openRecentProject, folder),
    resolvePendingOpen: (target: OpenTarget | 'cancel') => invoke(CHANNELS.resolvePendingOpen, target),
    getOpenedProject: () => invoke(CHANNELS.getOpenedProject),
    closeProject: () => invoke(CHANNELS.closeProject),
    exportProject: (request: ExportRequest) => invoke(CHANNELS.exportProject, request),
    importWord: () => invoke(CHANNELS.importWord),
  } as unknown as WyonApi;
}
