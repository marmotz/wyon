import { contextBridge, ipcRenderer } from 'electron';
import type { WyonApi } from '@wyon/core';
import { CHANNELS } from './channels';

// A narrow, typed API. ipcRenderer itself is never exposed.
const api: WyonApi = {
  openProject: () => ipcRenderer.invoke(CHANNELS.openProject),
};
contextBridge.exposeInMainWorld('wyon', api);
