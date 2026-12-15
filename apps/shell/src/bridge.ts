import { PROJECT_OPERATION_NAMES, type CreateProjectInput, type WyonApi } from '@wyon/core';
import { CHANNELS, operationChannel } from './channels';

/** Builds the API exposed to the interface from a function that calls the main process. */
export function createApi(invoke: (channel: string, ...args: unknown[]) => Promise<unknown>): WyonApi {
  const operations = Object.fromEntries(
    PROJECT_OPERATION_NAMES.map((name) => [name, (...args: unknown[]) => invoke(operationChannel(name), ...args)]),
  );
  return {
    ...operations,
    openProject: () => invoke(CHANNELS.openProject),
    createProject: (input: CreateProjectInput) => invoke(CHANNELS.createProject, input),
    closeProject: () => invoke(CHANNELS.closeProject),
  } as unknown as WyonApi;
}
