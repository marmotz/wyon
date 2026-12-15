import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_EDITOR_PREFS, EDITOR_PREFS_KEY, EditorPrefs, normaliseEditorPrefs } from './editor-prefs';

describe('normaliseEditorPrefs', () => {
  it('falls back to the defaults for anything unknown and clamps numbers', () => {
    expect(normaliseEditorPrefs({})).toEqual(DEFAULT_EDITOR_PREFS);
    const out = normaliseEditorPrefs({ theme: 'neon', font: 'comic', size: 500, lineHeight: 0, width: 'huge', justify: 'yes' });
    expect(out).toEqual({ ...DEFAULT_EDITOR_PREFS, size: 30, lineHeight: 1.3 });
  });

  it('defaults to the light, readable, justified and centred look', () => {
    expect(DEFAULT_EDITOR_PREFS).toMatchObject({ theme: 'auto', font: 'atkinson', justify: true });
  });
});

describe('EditorPrefs', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.resetTestingModule();
  });

  it('changes and remembers the appearance', () => {
    const prefs = TestBed.inject(EditorPrefs);
    prefs.set({ theme: 'sepia', size: 22 });
    expect(prefs.prefs()).toMatchObject({ theme: 'sepia', size: 22 });
    expect(JSON.parse(localStorage.getItem(EDITOR_PREFS_KEY)!)).toMatchObject({ theme: 'sepia', size: 22 });
    TestBed.resetTestingModule();
    expect(TestBed.inject(EditorPrefs).prefs().theme).toBe('sepia');
  });

  it('cycles themes, fonts and widths, and resizes within bounds', () => {
    const prefs = TestBed.inject(EditorPrefs);
    prefs.cycle('theme');
    expect(prefs.prefs().theme).toBe('paper');
    prefs.cycle('font');
    expect(prefs.prefs().font).toBe('source-sans');
    prefs.cycle('width');
    expect(prefs.prefs().width).toBe('wide');
    prefs.cycle('width');
    expect(prefs.prefs().width).toBe('narrow');
    prefs.set({ size: 30 });
    prefs.resize(1);
    expect(prefs.prefs().size).toBe(30);
    prefs.resize(-2);
    expect(prefs.prefs().size).toBe(28);
  });

  it('ignores a damaged stored value', () => {
    localStorage.setItem(EDITOR_PREFS_KEY, '{broken');
    expect(TestBed.inject(EditorPrefs).prefs()).toEqual(DEFAULT_EDITOR_PREFS);
  });
});
