import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { UI_PREFS_KEY, UiPrefs } from './ui-prefs';

describe('UiPrefs', () => {
  beforeEach(() => {
    localStorage.clear();
    delete document.documentElement.dataset['theme'];
    delete document.documentElement.dataset['palette'];
  });

  it('defaults to the honey palette in a light theme with the panel on the right', () => {
    const prefs = TestBed.inject(UiPrefs);
    expect(prefs.prefs()).toEqual({ theme: 'light', palette: 'honey', panelSide: 'right', navCollapsed: false });
  });

  it('applies the theme to the document and remembers the choice', async () => {
    const prefs = TestBed.inject(UiPrefs);
    prefs.set({ theme: 'dark', palette: 'sage', panelSide: 'left' });
    await TestBed.inject(UiPrefs) && (await Promise.resolve());
    TestBed.tick();
    expect(document.documentElement.dataset['theme']).toBe('dark');
    expect(document.documentElement.dataset['palette']).toBe('sage');
    expect(JSON.parse(localStorage.getItem(UI_PREFS_KEY) ?? '{}')).toMatchObject({ theme: 'dark', palette: 'sage', panelSide: 'left' });
  });

  it('reads stored preferences and ignores garbage', () => {
    localStorage.setItem(UI_PREFS_KEY, JSON.stringify({ theme: 'dark', panelSide: 'left', navCollapsed: true }));
    expect(TestBed.inject(UiPrefs).prefs()).toEqual({ theme: 'dark', palette: 'honey', panelSide: 'left', navCollapsed: true });
    TestBed.resetTestingModule();
    localStorage.setItem(UI_PREFS_KEY, '{not json');
    expect(TestBed.inject(UiPrefs).prefs().theme).toBe('light');
  });

  it('falls back to the default palette when the stored one is unknown', () => {
    localStorage.setItem(UI_PREFS_KEY, JSON.stringify({ palette: 'neon' }));
    expect(TestBed.inject(UiPrefs).prefs().palette).toBe('honey');
    TestBed.resetTestingModule();
    localStorage.setItem(UI_PREFS_KEY, JSON.stringify({ palette: 'plum' }));
    expect(TestBed.inject(UiPrefs).prefs().palette).toBe('plum');
  });
});
