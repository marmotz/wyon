import { describe, expect, it } from 'vitest';
import { comboFromEvent, formatCombo, normalizeCombo } from './combo';

const ev = (key: string, mods: Partial<{ ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean }> = {}) => ({
  key,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  shiftKey: false,
  ...mods,
});

describe('key combinations', () => {
  it('writes Ctrl as Mod, in a stable order', () => {
    expect(comboFromEvent(ev('k', { ctrlKey: true }))).toBe('Mod+K');
    expect(comboFromEvent(ev('P', { ctrlKey: true, shiftKey: true, altKey: true }))).toBe('Mod+Alt+Shift+P');
    expect(comboFromEvent(ev('1', { altKey: true }))).toBe('Alt+1');
    expect(comboFromEvent(ev('Escape'))).toBe('Escape');
    expect(comboFromEvent(ev(' ', { ctrlKey: true }))).toBe('Mod+Space');
  });

  it('keeps the Windows key apart from Ctrl', () => {
    expect(comboFromEvent(ev('k', { metaKey: true }), false)).toBe('Super+K');
    expect(comboFromEvent(ev('k', { ctrlKey: true, metaKey: true }), false)).toBe('Mod+Super+K');
    expect(comboFromEvent(ev('OS', { metaKey: true }), false)).toBeNull();
    expect(normalizeCombo('Super+k')).toBe('Super+K');
  });

  it('reads Cmd as Mod on macOS, and Control apart', () => {
    expect(comboFromEvent(ev('k', { metaKey: true }), true)).toBe('Mod+K');
    expect(comboFromEvent(ev('k', { ctrlKey: true }), true)).toBe('MacCtrl+K');
    expect(normalizeCombo('MacCtrl+k')).toBe('MacCtrl+K');
  });

  it('shows Mod as the key of the system', () => {
    expect(formatCombo('Mod+Shift+P', false)).toBe('Ctrl+Shift+P');
    expect(formatCombo('Mod+,', true)).toBe('Cmd+,');
    expect(formatCombo('MacCtrl+K', true)).toBe('Ctrl+K');
    expect(formatCombo('Alt+1', false)).toBe('Alt+1');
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
