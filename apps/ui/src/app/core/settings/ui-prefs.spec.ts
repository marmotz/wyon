import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { UI_PREFS_KEY, UiPrefs } from './ui-prefs';

describe('UiPrefs', () => {
  beforeEach(() => {
    localStorage.clear();
    delete document.documentElement.dataset['theme'];
  });

  it('defaults to a light theme with the panel on the right', () => {
    const prefs = TestBed.inject(UiPrefs);
    expect(prefs.prefs()).toEqual({ theme: 'light', panelSide: 'right', navCollapsed: false });
  });

  it('applies the theme to the document and remembers the choice', async () => {
    const prefs = TestBed.inject(UiPrefs);
    prefs.set({ theme: 'dark', panelSide: 'left' });
    await TestBed.inject(UiPrefs) && (await Promise.resolve());
    TestBed.tick();
    expect(document.documentElement.dataset['theme']).toBe('dark');
    expect(JSON.parse(localStorage.getItem(UI_PREFS_KEY) ?? '{}')).toMatchObject({ theme: 'dark', panelSide: 'left' });
  });

  it('reads stored preferences and ignores garbage', () => {
    localStorage.setItem(UI_PREFS_KEY, JSON.stringify({ theme: 'dark', panelSide: 'left', navCollapsed: true }));
    expect(TestBed.inject(UiPrefs).prefs()).toEqual({ theme: 'dark', panelSide: 'left', navCollapsed: true });
    TestBed.resetTestingModule();
    localStorage.setItem(UI_PREFS_KEY, '{not json');
    expect(TestBed.inject(UiPrefs).prefs().theme).toBe('light');
  });
});
