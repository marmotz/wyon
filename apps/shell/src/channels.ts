import type { ProjectOps } from '@wyon/core';

/** IPC channel names, shared by the main process and the preload script. */
export const CHANNELS = {
  openProject: 'project:open',
  createProject: 'project:create',
  closeProject: 'project:close',
} as const;

/** Channel of one project operation (`getSheet`, `saveText`, ...). */
export function operationChannel(name: keyof ProjectOps): string {
  return `project:op:${name}`;
}
