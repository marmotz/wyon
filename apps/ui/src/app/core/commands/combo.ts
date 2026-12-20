export interface KeyLike {
  readonly key: string;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly altKey: boolean;
  readonly shiftKey: boolean;
}

const MODIFIER_KEYS = new Set(['Control', 'Meta', 'OS', 'Super', 'Hyper', 'Alt', 'Shift', 'AltGraph']);

const onMac = (): boolean => /Mac|iPhone|iPad/.test(globalThis.navigator?.platform ?? '');

/**
 * Canonical key combination: `Mod` stands for Ctrl (Cmd on macOS), then `Alt`, `Shift`, then the key
 * (`Mod+Shift+P`, `Alt+1`, `Escape`). Null for a bare modifier press. The other key of the pair (Windows/Super,
 * or Control on macOS) is named apart, so that it never triggers a `Mod` shortcut.
 */
export function comboFromEvent(event: KeyLike, mac: boolean = onMac()): string | null {
  if (MODIFIER_KEYS.has(event.key)) {
    return null;
  }
  const key = event.key === ' ' ? 'Space' : event.key.length === 1 ? event.key.toUpperCase() : event.key;
  const parts: string[] = [];
  if (mac ? event.metaKey : event.ctrlKey) parts.push('Mod');
  if (!mac && event.metaKey) parts.push('Super');
  if (mac && event.ctrlKey) parts.push('MacCtrl');
  if (event.altKey) parts.push('Alt');
  if (event.shiftKey) parts.push('Shift');
  parts.push(key);
  return parts.join('+');
}

/** Same combination written in a stable order, so settings files typed by hand still match. */
export function normalizeCombo(combo: string): string {
  const parts = combo.split('+').map((p) => p.trim()).filter((p) => p !== '');
  const key = parts.pop() ?? '';
  const alias: Record<string, string> = { ctrl: 'Mod', cmd: 'Mod', control: 'Mod', meta: 'Mod', mod: 'Mod', super: 'Super', macctrl: 'MacCtrl', alt: 'Alt', shift: 'Shift' };
  const mods = new Set(parts.map((p) => alias[p.toLowerCase()] ?? p));
  const ordered = ['Mod', 'Super', 'MacCtrl', 'Alt', 'Shift'].filter((m) => mods.has(m));
  return [...ordered, key.length === 1 ? key.toUpperCase() : key].join('+');
}

/** A canonical combination as the author reads it on their keyboard: `Mod+K` is `Ctrl+K`, or `Cmd+K` on macOS. */
export function formatCombo(combo: string, mac: boolean = onMac()): string {
  const names: Record<string, string> = { Mod: mac ? 'Cmd' : 'Ctrl', MacCtrl: 'Ctrl' };
  return combo.split('+').map((part) => names[part] ?? part).join('+');
}
