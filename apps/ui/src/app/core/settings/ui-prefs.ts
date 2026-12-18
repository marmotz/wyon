import { DOCUMENT } from '@angular/common';
import { Service, effect, inject, signal } from '@angular/core';
import { SHEET_TYPES, type SheetType } from '@wyon/core';

export type Theme = 'light' | 'dark';

/** Colour palettes of the interface (each exists in a light and a dark theme). Honey is the default. */
export const PALETTES = ['honey', 'terracotta', 'sage', 'plum', 'rose'] as const;
export type Palette = (typeof PALETTES)[number];

/** What a quick capture becomes: a text at the root of the plan, or a sheet of a type. */
export type CaptureKind = 'text' | 'sheet';

export interface UiPrefsData {
  readonly theme: Theme;
  readonly palette: Palette;
  readonly navCollapsed: boolean;
  /** Last choice of the quick capture, preselected the next time. */
  readonly captureKind: CaptureKind;
  readonly captureSheetType: SheetType;
}

export const UI_PREFS_KEY = 'wyon.ui-prefs';
export const DEFAULT_UI_PREFS: UiPrefsData = { theme: 'light', palette: 'honey', navCollapsed: false, captureKind: 'sheet', captureSheetType: 'idea' };

function read(): UiPrefsData {
  try {
    const raw = globalThis.localStorage?.getItem(UI_PREFS_KEY);
    const data = raw ? (JSON.parse(raw) as Partial<UiPrefsData>) : {};
    return {
      theme: data.theme === 'dark' ? 'dark' : 'light',
      palette: PALETTES.find((p) => p === data.palette) ?? DEFAULT_UI_PREFS.palette,
      navCollapsed: data.navCollapsed === true,
      captureKind: data.captureKind === 'text' ? 'text' : 'sheet',
      captureSheetType: SHEET_TYPES.find((t) => t === data.captureSheetType) ?? DEFAULT_UI_PREFS.captureSheetType,
    };
  } catch {
    return DEFAULT_UI_PREFS;
  }
}

/** Per-device display preferences (theme, palette, layout). Light themes are the default (editor-appearance.md). */
@Service()
export class UiPrefs {
  private readonly document = inject(DOCUMENT);
  readonly prefs = signal<UiPrefsData>(read());

  constructor() {
    effect(() => {
      const prefs = this.prefs();
      this.document.documentElement.dataset['theme'] = prefs.theme;
      this.document.documentElement.dataset['palette'] = prefs.palette;
      try {
        globalThis.localStorage?.setItem(UI_PREFS_KEY, JSON.stringify(prefs));
      } catch {
        // Storage unavailable: the preferences simply do not persist.
      }
    });
  }

  set(patch: Partial<UiPrefsData>): void {
    this.prefs.update((p) => ({ ...p, ...patch }));
  }
}
