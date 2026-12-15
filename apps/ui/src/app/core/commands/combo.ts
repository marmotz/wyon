export interface KeyLike {
  readonly key: string;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly altKey: boolean;
  readonly shiftKey: boolean;
}

const MODIFIER_KEYS = new Set(['Control', 'Meta', 'Alt', 'Shift', 'AltGraph']);

/**
 * Canonical key combination: `Mod` stands for Ctrl or Cmd, then `Alt`, `Shift`, then the key
 * (`Mod+Shift+P`, `Alt+1`, `Escape`). Null for a bare modifier press.
 */
export function comboFromEvent(event: KeyLike): string | null {
  if (MODIFIER_KEYS.has(event.key)) {
    return null;
  }
  const key = event.key === ' ' ? 'Space' : event.key.length === 1 ? event.key.toUpperCase() : event.key;
  const parts: string[] = [];
  if (event.ctrlKey || event.metaKey) parts.push('Mod');
  if (event.altKey) parts.push('Alt');
  if (event.shiftKey) parts.push('Shift');
  parts.push(key);
  return parts.join('+');
}

/** Same combination written in a stable order, so settings files typed by hand still match. */
export function normalizeCombo(combo: string): string {
  const parts = combo.split('+').map((p) => p.trim()).filter((p) => p !== '');
  const key = parts.pop() ?? '';
  const alias: Record<string, string> = { ctrl: 'Mod', cmd: 'Mod', control: 'Mod', meta: 'Mod', mod: 'Mod', alt: 'Alt', shift: 'Shift' };
  const mods = new Set(parts.map((p) => alias[p.toLowerCase()] ?? p));
  const ordered = ['Mod', 'Alt', 'Shift'].filter((m) => mods.has(m));
  return [...ordered, key.length === 1 ? key.toUpperCase() : key].join('+');
}
