import { DOCUMENT } from '@angular/common';
import { Service, effect, inject, signal } from '@angular/core';

export type Theme = 'light' | 'dark';
export type PanelSide = 'left' | 'right';

export interface UiPrefsData {
  readonly theme: Theme;
  /** Side of the sheet panel (screens.md): the author chooses. */
  readonly panelSide: PanelSide;
  readonly navCollapsed: boolean;
}

export const UI_PREFS_KEY = 'wyon.ui-prefs';
export const DEFAULT_UI_PREFS: UiPrefsData = { theme: 'light', panelSide: 'right', navCollapsed: false };

function read(): UiPrefsData {
  try {
    const raw = globalThis.localStorage?.getItem(UI_PREFS_KEY);
    const data = raw ? (JSON.parse(raw) as Partial<UiPrefsData>) : {};
    return {
      theme: data.theme === 'dark' ? 'dark' : 'light',
      panelSide: data.panelSide === 'left' ? 'left' : 'right',
      navCollapsed: data.navCollapsed === true,
    };
  } catch {
    return DEFAULT_UI_PREFS;
  }
}

/** Per-device display preferences (theme, layout). Light themes are the default (editor-appearance.md). */
@Service()
export class UiPrefs {
  private readonly document = inject(DOCUMENT);
  readonly prefs = signal<UiPrefsData>(read());

  constructor() {
    effect(() => {
      const prefs = this.prefs();
      this.document.documentElement.dataset['theme'] = prefs.theme;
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
