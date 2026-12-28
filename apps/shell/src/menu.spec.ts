import type { MenuItemConstructorOptions } from 'electron';
import { describe, expect, it, vi } from 'vitest';
import { menuTemplate } from './menu';

const flatten = (items: MenuItemConstructorOptions[]): MenuItemConstructorOptions[] =>
  items.flatMap((item) => [item, ...(Array.isArray(item.submenu) ? flatten(item.submenu) : [])]);

const build = (platform: NodeJS.Platform, quit: () => void = () => undefined) => flatten(menuTemplate(platform, 'WYON', quit));

describe.each<NodeJS.Platform>(['linux', 'win32', 'darwin'])('menuTemplate on %s', (platform) => {
  it('closes the window with Ctrl+Q only', () => {
    const bound = build(platform).filter((item) => item.accelerator !== undefined);
    expect(bound).toEqual([{ role: 'close', accelerator: 'CmdOrCtrl+Q' }]);
  });

  it('has no role that brings Ctrl+W or Cmd+Q back', () => {
    const roles = build(platform).map((item) => item.role);
    for (const role of ['fileMenu', 'windowMenu', 'appMenu', 'quit']) expect(roles).not.toContain(role);
    expect(roles.filter((role) => role === 'close')).toHaveLength(1);
  });

  it('keeps the edit and view menus', () => {
    const roles = build(platform).map((item) => item.role);
    expect(roles).toContain('editMenu');
    expect(roles).toContain('viewMenu');
  });
});

describe('menuTemplate application menu', () => {
  it('exists on macOS only', () => {
    expect(build('darwin')[0]?.label).toBe('WYON');
    expect(build('linux').map((item) => item.label)).not.toContain('WYON');
    expect(build('win32').map((item) => item.label)).not.toContain('WYON');
  });

  it('quits from its entry, which has no shortcut', () => {
    const quit = vi.fn();
    const entry = build('darwin', quit).find((item) => item.label === 'Quit WYON');
    expect(entry?.accelerator).toBeUndefined();
    (entry?.click as () => void)();
    expect(quit).toHaveBeenCalledOnce();
  });
});
