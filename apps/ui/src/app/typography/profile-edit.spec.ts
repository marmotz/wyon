import { DEFAULT_LAYOUT, NEUTRAL_TEXT, type TypographyProfile } from '@wyon/core';
import { describe, expect, it } from 'vitest';
import { blankProfile, duplicateProfile, freeId, getPath, setDialogueDash, setPath, slugId } from './profile-edit';

const base: TypographyProfile = { id: 'fr', name: 'Français', language: 'fr', text: { ...NEUTRAL_TEXT }, layout: { ...DEFAULT_LAYOUT }, extra: {} };

describe('profile edition helpers', () => {
  it('reads and writes a nested value without touching the original', () => {
    const next = setPath(base, ['text', 'quotes', 'open'], '«');
    expect(getPath(next, ['text', 'quotes', 'open'])).toBe('«');
    expect(getPath(next, ['text', 'quotes', 'close'])).toBe('"');
    expect(base.text.quotes.open).toBe('"');
    expect(setPath(base, ['layout', 'justified'], true).layout.justified).toBe(true);
  });

  it('sets, changes and clears the dialogue dash', () => {
    const withDash = setDialogueDash(base, { char: '—' });
    expect(withDash.text.dialogueDash).toEqual({ char: '—', spaceAfter: 'space' });
    expect(setDialogueDash(withDash, { spaceAfter: 'nbsp' }).text.dialogueDash).toEqual({ char: '—', spaceAfter: 'nbsp' });
    expect(setDialogueDash(withDash, { char: '' }).text.dialogueDash).toBeNull();
  });

  it('makes ids from names, and free ids', () => {
    expect(slugId('Roman noir, édition 2')).toBe('roman-noir-edition-2');
    expect(slugId('???')).toBe('profile');
    expect(freeId('novel', new Set(['novel', 'novel-2']))).toBe('novel-3');
    expect(freeId('novel', new Set())).toBe('novel');
  });

  it('duplicates a profile under a new id and name, rules included', () => {
    const copy = duplicateProfile(setPath(base, ['text', 'ellipsis'], '…'), 'Poème', new Set(['poeme']));
    expect(copy).toMatchObject({ id: 'poeme-2', name: 'Poème', language: 'fr' });
    expect(copy.text.ellipsis).toBe('…');
    expect(copy.text).not.toBe(base.text);
  });

  it('starts a blank profile from neutral rules', () => {
    expect(blankProfile('Short story', 'en-GB', new Set())).toMatchObject({ id: 'short-story', language: 'en-GB', text: NEUTRAL_TEXT, layout: DEFAULT_LAYOUT });
  });
});
