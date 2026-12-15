import { describe, expect, it } from 'vitest';
import { comboFromEvent, normalizeCombo } from './combo';

const ev = (key: string, mods: Partial<{ ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean }> = {}) => ({
  key,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  shiftKey: false,
  ...mods,
});

describe('key combinations', () => {
  it('writes Ctrl and Cmd as Mod, in a stable order', () => {
    expect(comboFromEvent(ev('k', { ctrlKey: true }))).toBe('Mod+K');
    expect(comboFromEvent(ev('k', { metaKey: true }))).toBe('Mod+K');
    expect(comboFromEvent(ev('P', { ctrlKey: true, shiftKey: true, altKey: true }))).toBe('Mod+Alt+Shift+P');
    expect(comboFromEvent(ev('1', { altKey: true }))).toBe('Alt+1');
    expect(comboFromEvent(ev('Escape'))).toBe('Escape');
    expect(comboFromEvent(ev(' ', { ctrlKey: true }))).toBe('Mod+Space');
  });

  it('ignores a bare modifier press', () => {
    expect(comboFromEvent(ev('Control', { ctrlKey: true }))).toBeNull();
    expect(comboFromEvent(ev('Shift', { shiftKey: true }))).toBeNull();
  });

  it('normalizes hand-written combinations', () => {
    expect(normalizeCombo('ctrl+shift+p')).toBe('Mod+Shift+P');
    expect(normalizeCombo('Ctrl+Shift+p')).toBe('Mod+Shift+P');
    expect(normalizeCombo('Shift+Alt+n')).toBe('Alt+Shift+N');
    expect(normalizeCombo('Cmd+K')).toBe('Mod+K');
  });
});
