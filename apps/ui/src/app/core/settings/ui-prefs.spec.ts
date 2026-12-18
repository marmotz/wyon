import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { UI_PREFS_KEY, UiPrefs } from './ui-prefs';

describe('UiPrefs', () => {
  beforeEach(() => {
    localStorage.clear();
    delete document.documentElement.dataset['theme'];
    delete document.documentElement.dataset['palette'];
  });

  it('defaults to the honey palette in a light theme', () => {
    const prefs = TestBed.inject(UiPrefs);
    expect(prefs.prefs()).toEqual({ theme: 'light', palette: 'honey', navCollapsed: false, captureKind: 'sheet', captureSheetType: 'idea' });
  });

  it('applies the theme to the document and remembers the choice', async () => {
    const prefs = TestBed.inject(UiPrefs);
    prefs.set({ theme: 'dark', palette: 'sage' });
    await TestBed.inject(UiPrefs) && (await Promise.resolve());
    TestBed.tick();
    expect(document.documentElement.dataset['theme']).toBe('dark');
    expect(document.documentElement.dataset['palette']).toBe('sage');
    expect(JSON.parse(localStorage.getItem(UI_PREFS_KEY) ?? '{}')).toMatchObject({ theme: 'dark', palette: 'sage' });
  });

  it('reads stored preferences and ignores garbage', () => {
    localStorage.setItem(UI_PREFS_KEY, JSON.stringify({ theme: 'dark', panelSide: 'left', navCollapsed: true }));
    expect(TestBed.inject(UiPrefs).prefs()).toEqual({ theme: 'dark', palette: 'honey', navCollapsed: true, captureKind: 'sheet', captureSheetType: 'idea' });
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

  it('remembers the last quick capture choice and ignores an unknown type', () => {
    localStorage.setItem(UI_PREFS_KEY, JSON.stringify({ captureKind: 'text', captureSheetType: 'place' }));
    expect(TestBed.inject(UiPrefs).prefs()).toMatchObject({ captureKind: 'text', captureSheetType: 'place' });
    TestBed.resetTestingModule();
    localStorage.setItem(UI_PREFS_KEY, JSON.stringify({ captureKind: 'nonsense', captureSheetType: 'spaceship' }));
    expect(TestBed.inject(UiPrefs).prefs()).toMatchObject({ captureKind: 'sheet', captureSheetType: 'idea' });
  });
});
