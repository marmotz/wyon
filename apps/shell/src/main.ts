import { AppService, type ExportFormat } from '@wyon/core';
import * as exchange from '@wyon/exchange';
import { BrowserWindow, app, dialog, ipcMain } from 'electron';
import { join } from 'node:path';
import { createFsStore } from './fs-store';
import { createLanguagePackSource } from './language-source';
import { registerProjectIpc, type Dialogs, type PdfRenderer } from './session';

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

const FILTERS: Record<ExportFormat, { name: string; extensions: string[] }[]> = {
  docx: [{ name: 'Word', extensions: ['docx'] }],
  markdown: [{ name: 'Markdown', extensions: ['md'] }],
  txt: [{ name: 'Text', extensions: ['txt'] }],
  epub: [{ name: 'ePub', extensions: ['epub'] }],
  pdf: [{ name: 'PDF', extensions: ['pdf'] }],
};

const dialogs: Dialogs = {
  async chooseFolder(purpose) {
    const choice = await dialog.showOpenDialog({
      properties: purpose === 'create' ? ['openDirectory', 'createDirectory'] : ['openDirectory'],
    });
    return choice.canceled || !choice.filePaths[0] ? null : choice.filePaths[0];
  },
  async chooseSaveFile({ defaultName, format }) {
    const choice = await dialog.showSaveDialog({ defaultPath: defaultName, filters: FILTERS[format] });
    return choice.canceled || !choice.filePath ? null : choice.filePath;
  },
  async chooseOpenFile() {
    const choice = await dialog.showOpenDialog({ properties: ['openFile'], filters: FILTERS.docx });
    return choice.canceled || !choice.filePaths[0] ? null : choice.filePaths[0];
  },
};

/** Prints the book page in a hidden window with no script, no preload and no access to anything else (T25). */
const pdf: PdfRenderer = {
  async print(html) {
    const window = new BrowserWindow({
      show: false,
      webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, javascript: false },
    });
    try {
      window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
      await window.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
      return new Uint8Array(await window.webContents.printToPDF({ preferCSSPageSize: true, printBackground: true }));
    } finally {
      window.destroy();
    }
  },
};

app.whenReady().then(() => {
  registerProjectIpc({
    ipc: ipcMain,
    dialogs,
    pdf,
    exchange,
    app: new AppService({
      // settings and global profiles live in the user's data folder
      config: createFsStore(app.getPath('userData')),
      // the build copies `languages/` next to this script
      languages: createLanguagePackSource(join(__dirname, 'languages')),
    }),
  });
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
