import { contextBridge, ipcRenderer } from 'electron';
import { createApi } from './bridge';

// A narrow, typed API. ipcRenderer itself is never exposed.
contextBridge.exposeInMainWorld('wyon', createApi((channel, ...args) => ipcRenderer.invoke(channel, ...args)));
