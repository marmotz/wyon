import { contextBridge, ipcRenderer } from 'electron';
import { createApi } from './bridge';
import { CHANNELS } from './channels';
import { recheckSpelling, type Checkable } from './spelling-recheck';

// Handled here, the page has nothing to say about it.
ipcRenderer.on(CHANNELS.dictionaryReady, () => {
  recheckSpelling((globalThis as unknown as { document: { activeElement: Checkable | null } }).document.activeElement);
});

// A narrow, typed API. ipcRenderer itself is never exposed.
contextBridge.exposeInMainWorld(
  'wyon',
  createApi(
    (channel, ...args) => ipcRenderer.invoke(channel, ...args),
    (channel, listener) => {
      // the event is not handed over: it would expose ipcRenderer through `sender`
      const handler = (_event: unknown, payload: unknown): void => listener(payload);
      ipcRenderer.on(channel, handler);
      return () => void ipcRenderer.removeListener(channel, handler);
    },
  ),
);
