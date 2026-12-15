import { app, BrowserWindow, dialog, ipcMain } from 'electron';
import { join } from 'node:path';
import { registerProjectIpc } from './session';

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
  registerProjectIpc({
    ipc: ipcMain,
    dialogs: {
      async chooseFolder(purpose) {
        const choice = await dialog.showOpenDialog({
          properties: purpose === 'create' ? ['openDirectory', 'createDirectory'] : ['openDirectory'],
        });
        return choice.canceled || !choice.filePaths[0] ? null : choice.filePaths[0];
      },
    },
  });
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
