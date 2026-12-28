import { AppService, type ExportFormat } from '@wyon/core';
import * as exchange from '@wyon/exchange';
import { BrowserWindow, Menu, app, dialog, ipcMain, screen, session as electronSession } from 'electron';
import { join } from 'node:path';
import { devServerUrl, isDevNavigation } from './dev-url';
import { directoryExists } from './files';
import { createFsStore } from './fs-store';
import { createLanguagePackSource } from './language-source';
import { menuTemplate } from './menu';
import { CHANNELS } from './channels';
import { registerProjectIpc, type Dialogs, type PdfRenderer, type WindowHost, type WindowPort } from './session';
import { checkTextOnLoad, contextMenuRequest, recheckWhenSettled } from './spelling';
import { HOME_KEY, WindowStateTracker, createWindowStateStore, fitToDisplays, type WindowState, type WindowStateStore } from './window-state';

const fit = (state: WindowState | undefined): WindowState =>
  fitToDisplays(
    state,
    screen.getAllDisplays().map((display) => display.workArea),
    screen.getPrimaryDisplay().workArea,
  );

/** Gap between a new window and the one that had the focus, so they never overlap exactly. */
const CASCADE_OFFSET = 30;

/** One store for every window: its writes are queued, two stores on the same file would overlap. */
let windowStates: WindowStateStore | null = null;

/** The windows, by the id of their web contents (the id the session knows them by). */
const windows = new Map<number, { window: BrowserWindow; port: WindowPort }>();

/** Frees the project of a closed window (set once the session is registered). */
let release: (windowId: number) => void = () => undefined;
/** Makes the spell checker follow a window (set once the session is registered). */
let focus: (windowId: number) => void = () => undefined;

function createWindow(): number {
  windowStates ??= createWindowStateStore(app.getPath('userData'));
  const store = windowStates;
  const focused = BrowserWindow.getFocusedWindow();
  const home = fit(store.get(HOME_KEY));
  const state = focused
    ? fit({ ...home, x: focused.getBounds().x + CASCADE_OFFSET, y: focused.getBounds().y + CASCADE_OFFSET, maximized: false, fullScreen: false })
    : home;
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
  // Fired only when the page did not call preventDefault() on the DOM event.
  window.webContents.on('context-menu', (_event, params) => {
    window.webContents.send(CHANNELS.contextMenu, contextMenuRequest(params, window.webContents.getZoomFactor()));
  });
  if (devUrl) {
    // `npm run dev`: the interface comes from the Angular dev server (live reload).
    void window.loadURL(devUrl);
  } else {
    void window.loadFile(join(__dirname, 'ui', 'index.html'));
  }
  // One state per project: keep the one of the project that was shown, then restore the one of the project now shown.
  const id = window.webContents.id;
  windows.set(id, {
    window,
    port: {
      projectChanged(_windowId, folder) {
        tracker.save();
        const key = folder ?? HOME_KEY;
        tracker.setKey(key);
        const saved = store.get(key);
        if (saved) tracker.apply(fit(saved));
      },
    },
  });
  window.on('focus', () => focus(id));
  window.once('closed', () => {
    windows.delete(id);
    release(id);
  });
  return id;
}

const host: WindowHost = {
  open: createWindow,
  focus(id) {
    const entry = windows.get(id);
    if (!entry) return;
    if (entry.window.isMinimized()) entry.window.restore();
    entry.window.focus();
  },
};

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

checkTextOnLoad(app.commandLine);

app.whenReady().then(() => {
  Menu.setApplicationMenu(Menu.buildFromTemplate(menuTemplate(process.platform, app.name, () => app.quit())));
  const session = registerProjectIpc({
    host,
    window: { projectChanged: (windowId, folder) => windows.get(windowId)?.port.projectChanged(windowId, folder) },
    ipc: ipcMain,
    dialogs,
    pdf,
    exchange,
    spellSession: electronSession.defaultSession,
    appVersion: app.getVersion(),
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
  release = session.release;
  focus = (windowId) => void session.focus(windowId);
  // a dictionary loaded after the text (first use of a language) does not get it checked by itself
  electronSession.defaultSession.on('spellcheck-dictionary-initialized', () => {
    recheckWhenSettled(() => {
      for (const { window } of windows.values()) window.webContents.send(CHANNELS.dictionaryReady);
    });
  });
  // the interface language and the global words apply even before a window takes the focus
  void session.resyncSpelling();
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
