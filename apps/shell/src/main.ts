import { app, BrowserWindow, dialog, ipcMain } from 'electron';
import { join } from 'node:path';
import { checkProject } from '@wyon/core';
import { CHANNELS } from './channels';
import { createFsStore } from './fs-store';

function createWindow(): void {
  const window = new BrowserWindow({
    width: 1100,
    height: 760,
    webPreferences: {
      preload: join(__dirname, 'preload.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });
  // The interface never opens windows or leaves its own page.
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (event) => event.preventDefault());
  void window.loadFile(join(__dirname, 'ui', 'index.html'));
}

app.whenReady().then(() => {
  ipcMain.handle(CHANNELS.openProject, async () => {
    const choice = await dialog.showOpenDialog({ properties: ['openDirectory'] });
    const folder = choice.filePaths[0];
    if (choice.canceled || !folder) {
      return null;
    }
    return { folder, ...(await checkProject(createFsStore(folder))) };
  });
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
