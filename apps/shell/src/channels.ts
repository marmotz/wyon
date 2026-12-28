import type { AppOps, ProjectOps } from '@wyon/core';

/** IPC channel names, shared by the main process and the preload script. */
export const CHANNELS = {
  openProject: 'project:open',
  createProject: 'project:create',
  openExistingProject: 'project:open-existing',
  openRecentProject: 'project:open-recent',
  resolvePendingOpen: 'project:resolve-pending',
  getOpenedProject: 'project:get-opened',
  closeProject: 'project:close',
  exportProject: 'project:export',
  importWord: 'project:import-word',
  /** Sent by the main process to the window, unlike the others. */
  contextMenu: 'spelling:context-menu',
  replaceMisspelling: 'spelling:replace',
  addWord: 'spelling:add-word',
  /** Sent by the main process too: a spell check dictionary has just been loaded. */
  dictionaryReady: 'spelling:dictionary-ready',
} as const;

/** Channel of one project operation (`getSheet`, `saveText`, ...). */
export function operationChannel(name: keyof ProjectOps): string {
  return `project:op:${name}`;
}

/** Channel of one application operation (`getSettings`, `getUiStrings`, ...). */
export function appChannel(name: keyof AppOps): string {
  return `app:op:${name}`;
}
