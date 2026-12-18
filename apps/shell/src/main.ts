import { AppService, type ExportFormat } from '@wyon/core';
import * as exchange from '@wyon/exchange';
import { BrowserWindow, app, dialog, ipcMain, screen } from 'electron';
import { join } from 'node:path';
import { devServerUrl, isDevNavigation } from './dev-url';
import { directoryExists } from './files';
import { createFsStore } from './fs-store';
import { createLanguagePackSource } from './language-source';
import { registerProjectIpc, type Dialogs, type PdfRenderer, type WindowPort } from './session';
import { HOME_KEY, WindowStateTracker, createWindowStateStore, fitToDisplays, type WindowState } from './window-state';

const fit = (state: WindowState | undefined): WindowState =>
  fitToDisplays(
    state,
    screen.getAllDisplays().map((display) => display.workArea),
    screen.getPrimaryDisplay().workArea,
  );

function createWindow(): WindowPort {
  const store = createWindowStateStore(app.getPath('userData'));
  const state = fit(store.get(HOME_KEY));
  const window = new BrowserWindow({
    x: state.x,
    y: state.y,
    width: state.width,
    height: state.height,
    // Hidden until the saved geometry is applied, so the window never shows up at a default size or place first.
    show: false,
    icon: join(__dirname, 'icon.png'),
    // The menu bar stays hidden (Alt shows it); its accelerators keep working.
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, 'preload.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });
  window.once('ready-to-show', () => {
    // Some window managers ignore the position given at construction: set the bounds again before showing.
    window.setBounds({ x: state.x, y: state.y, width: state.width, height: state.height });
    if (state.maximized) window.maximize();
    if (state.fullScreen) window.setFullScreen(true);
    window.show();
  });
  const tracker = new WindowStateTracker(window, store);
  // The interface never opens windows or leaves its own page.
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  const devUrl = devServerUrl(process.env['WYON_DEV_URL'], app.isPackaged);
  // Dev only: the dev server reloads the page by navigating to itself.
  window.webContents.on('will-navigate', (event) => {
    if (!isDevNavigation(event.url, devUrl)) event.preventDefault();
  });
  if (devUrl) {
    // `npm run dev`: the interface comes from the Angular dev server (live reload).
    void window.loadURL(devUrl);
  } else {
    void window.loadFile(join(__dirname, 'ui', 'index.html'));
  }
  // One state per project: keep the one of the project that was shown, then restore the one of the project now shown.
  return {
    projectChanged(folder) {
      tracker.save();
      const key = folder ?? HOME_KEY;
      tracker.setKey(key);
      const saved = store.get(key);
      if (saved) tracker.apply(fit(saved));
    },
  };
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

/** The window the session talks to: the last one created (the session is single, so is the window). */
let activeWindow: WindowPort | null = null;

app.whenReady().then(() => {
  registerProjectIpc({
    window: { projectChanged: (folder) => activeWindow?.projectChanged(folder) },
    ipc: ipcMain,
    dialogs,
    pdf,
    exchange,
    app: new AppService({
      // settings and global profiles live in the user's data folder
      config: createFsStore(app.getPath('userData')),
      // the build copies `languages/` next to this script; in dev the repository folder is read directly, so an edited
      // pack shows up after a window reload (Ctrl+R) with no restart
      languages: createLanguagePackSource(
        devServerUrl(process.env['WYON_DEV_URL'], app.isPackaged)
          ? join(__dirname, '..', '..', '..', 'languages')
          : join(__dirname, 'languages'),
      ),
      // a project whose folder is gone is dropped from the recent list
      folderExists: directoryExists,
    }),
  });
  activeWindow = createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) activeWindow = createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
