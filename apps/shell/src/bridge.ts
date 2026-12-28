import { APP_OPERATION_NAMES, PROJECT_OPERATION_NAMES } from '@wyon/core/operations';
import type { ContextMenuRequest, CreateProjectInput, DictionaryScope, ExportRequest, OpenTarget, WyonApi } from '@wyon/core';
import { CHANNELS, appChannel, operationChannel } from './channels';

/**
 * Builds the API exposed to the interface from a function that calls the main process and one that listens to it
 * (which returns how to stop listening).
 */
export function createApi(
  invoke: (channel: string, ...args: unknown[]) => Promise<unknown>,
  listen: (channel: string, listener: (payload: unknown) => void) => () => void,
): WyonApi {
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
    onContextMenu: (listener: (request: ContextMenuRequest) => void) =>
      listen(CHANNELS.contextMenu, (payload) => listener(payload as ContextMenuRequest)),
    replaceMisspelling: (word: string) => invoke(CHANNELS.replaceMisspelling, word),
    addWord: (word: string, scope: DictionaryScope) => invoke(CHANNELS.addWord, word, scope),
  } as unknown as WyonApi;
}
