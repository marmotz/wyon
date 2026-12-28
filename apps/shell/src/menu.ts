import type { MenuItemConstructorOptions } from 'electron';

/**
 * Model of the application menu. It replaces the default Electron menu, whose Ctrl+W closes the window: here only
 * Ctrl+Q does, on the active window, and Ctrl+W is left to the interface.
 * `quit` is the macOS "Quit" entry: it has no shortcut, so Cmd+Q closes the active window only.
 */
export function menuTemplate(platform: NodeJS.Platform, appName: string, quit: () => void): MenuItemConstructorOptions[] {
  const appMenu: MenuItemConstructorOptions = {
    label: appName,
    submenu: [
      { role: 'about' },
      { type: 'separator' },
      { role: 'services' },
      { type: 'separator' },
      { role: 'hide' },
      { role: 'hideOthers' },
      { role: 'unhide' },
      { type: 'separator' },
      { label: `Quit ${appName}`, click: () => quit() },
    ],
  };
  return [
    ...(platform === 'darwin' ? [appMenu] : []),
    { label: 'File', submenu: [{ role: 'close', accelerator: 'CmdOrCtrl+Q' }] },
    { role: 'editMenu' },
    { role: 'viewMenu' },
    // Written by hand: the `windowMenu` role brings its own "close" entry, bound to Ctrl+W.
    { label: 'Window', submenu: [{ role: 'minimize' }, { role: 'zoom' }] },
  ];
}
