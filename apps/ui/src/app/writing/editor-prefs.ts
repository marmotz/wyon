import { Service, signal } from '@angular/core';

/** Themes of the writing area (editor-appearance.md): light ones first, dark ones too. `auto` follows the application. */
export const EDITOR_THEMES = ['auto', 'paper', 'sepia', 'dusk', 'night'] as const;
export type EditorTheme = (typeof EDITOR_THEMES)[number];

/** Candidate fonts (D89): sans serif, readable first. Inter is the default (D98). */
export const EDITOR_FONTS = [
  { id: 'inter', name: 'Inter', stack: "'Inter Variable', 'Inter'" },
  { id: 'atkinson', name: 'Atkinson Hyperlegible Next', stack: "'Atkinson Hyperlegible Next', 'Atkinson Hyperlegible'" },
  { id: 'source-sans', name: 'Source Sans 3', stack: "'Source Sans 3', 'Source Sans Pro'" },
  { id: 'plex-sans', name: 'IBM Plex Sans', stack: "'IBM Plex Sans'" },
  { id: 'nunito-sans', name: 'Nunito Sans', stack: "'Nunito Sans'" },
  { id: 'open-sans', name: 'Open Sans', stack: "'Open Sans'" },
  { id: 'dm-sans', name: 'DM Sans', stack: "'DM Sans'" },
  { id: 'work-sans', name: 'Work Sans', stack: "'Work Sans'" },
] as const;
export type EditorFontId = (typeof EDITOR_FONTS)[number]['id'];

export const EDITOR_WIDTHS = ['narrow', 'medium', 'wide'] as const;
export type EditorWidth = (typeof EDITOR_WIDTHS)[number];

export const SIZE_RANGE = { min: 14, max: 30, step: 1 } as const;
export const LINE_RANGE = { min: 1.3, max: 2.4, step: 0.1 } as const;

export interface EditorPrefsData {
  readonly theme: EditorTheme;
  readonly font: EditorFontId;
  /** Text size in pixels. */
  readonly size: number;
  readonly lineHeight: number;
  readonly width: EditorWidth;
  /** Centred and justified text (D75). The look of the editor never reaches the export (D82). */
  readonly justify: boolean;
  /** Writing aids, each can be switched off (assistance.md). */
  readonly repetitions: boolean;
  readonly weakWords: boolean;
  readonly tips: boolean;
  /** The appearance settings are shown in the side column. */
  readonly appearanceOpen: boolean;
  /** The side list of the aids is shown. */
  readonly assistOpen: boolean;
  /** The plan is shown beside the text, when the aids are not. */
  readonly outlineOpen: boolean;
}

export const EDITOR_PREFS_KEY = 'wyon.editor-prefs';

export const DEFAULT_EDITOR_PREFS: EditorPrefsData = {
  theme: 'auto',
  font: 'inter',
  size: 19,
  lineHeight: 1.7,
  width: 'medium',
  justify: true,
  repetitions: true,
  weakWords: false,
  tips: true,
  appearanceOpen: false,
  assistOpen: false,
  outlineOpen: true,
};

const clamp = (value: unknown, min: number, max: number, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;

/** Cleans stored values: anything unknown falls back to the default (tolerant reading). */
export function normaliseEditorPrefs(raw: Partial<Record<keyof EditorPrefsData, unknown>>): EditorPrefsData {
  const d = DEFAULT_EDITOR_PREFS;
  const bool = (v: unknown, fallback: boolean): boolean => (typeof v === 'boolean' ? v : fallback);
  return {
    theme: EDITOR_THEMES.find((t) => t === raw.theme) ?? d.theme,
    font: EDITOR_FONTS.find((f) => f.id === raw.font)?.id ?? d.font,
    size: Math.round(clamp(raw.size, SIZE_RANGE.min, SIZE_RANGE.max, d.size)),
    lineHeight: Math.round(clamp(raw.lineHeight, LINE_RANGE.min, LINE_RANGE.max, d.lineHeight) * 10) / 10,
    width: EDITOR_WIDTHS.find((w) => w === raw.width) ?? d.width,
    justify: bool(raw.justify, d.justify),
    repetitions: bool(raw.repetitions, d.repetitions),
    weakWords: bool(raw.weakWords, d.weakWords),
    tips: bool(raw.tips, d.tips),
    appearanceOpen: bool(raw.appearanceOpen, d.appearanceOpen),
    assistOpen: bool(raw.assistOpen, d.assistOpen),
    outlineOpen: bool(raw.outlineOpen, d.outlineOpen),
  };
}

function read(): EditorPrefsData {
  try {
    const raw = globalThis.localStorage?.getItem(EDITOR_PREFS_KEY);
    return normaliseEditorPrefs(raw ? (JSON.parse(raw) as Partial<Record<keyof EditorPrefsData, unknown>>) : {});
  } catch {
    return DEFAULT_EDITOR_PREFS;
  }
}

/** Per-device preferences of the writing area: theme, font, layout and which aids are on. */
@Service()
export class EditorPrefs {
  readonly prefs = signal<EditorPrefsData>(read());

  set(patch: Partial<EditorPrefsData>): void {
    this.prefs.update((p) => normaliseEditorPrefs({ ...p, ...patch }));
    try {
      globalThis.localStorage?.setItem(EDITOR_PREFS_KEY, JSON.stringify(this.prefs()));
    } catch {
      // Storage unavailable: the preferences simply do not persist.
    }
  }

  /** Shows or hides the aids or the appearance settings; opening one closes the other. */
  togglePanel(panel: 'assist' | 'appearance'): void {
    const open = !this.prefs()[`${panel}Open`];
    this.set({ assistOpen: false, appearanceOpen: false, [`${panel}Open`]: open });
  }

  /** Next value of a list-valued preference, wrapping around. */
  cycle<K extends 'theme' | 'font' | 'width'>(key: K): void {
    const lists = { theme: EDITOR_THEMES, font: EDITOR_FONTS.map((f) => f.id), width: EDITOR_WIDTHS } as const;
    const list = lists[key] as readonly string[];
    const index = list.indexOf(this.prefs()[key] as string);
    this.set({ [key]: list[(index + 1) % list.length] } as Partial<EditorPrefsData>);
  }

  resize(delta: number): void {
    this.set({ size: this.prefs().size + delta });
  }
}
