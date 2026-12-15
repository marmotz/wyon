import { describe, expect, it } from 'vitest';
import { parseProfile, stringifyProfile } from './profile';
import { starter } from '../../test/language-helpers';

describe('profile file', () => {
  it('reads the starter profiles without warning', () => {
    for (const code of ['fr', 'en-GB', 'en-US']) {
      expect(starter(code).language).toBe(code);
    }
  });

  it('round-trips: write then read gives the same profile', () => {
    for (const code of ['fr', 'en-GB', 'en-US']) {
      const profile = starter(code);
      const again = parseProfile(stringifyProfile(profile));
      expect(again.warnings).toEqual([]);
      expect(again.profile).toEqual(profile);
    }
  });

  it('writes spaces by name, readable in the file', () => {
    const text = stringifyProfile(starter('fr'));
    expect(text).toContain('spaceInsideQuotes: nbsp');
    expect(text).toContain('space: nbsp');
  });

  it('keeps unknown keys (newer file) when rewriting', () => {
    const source = 'id: x\nname: X\nlanguage: fr\nfuture: { feature: 1 }\n';
    const { profile } = parseProfile(source);
    expect(profile.extra).toEqual({ future: { feature: 1 } });
    expect(stringifyProfile(profile)).toContain('future:');
  });

  it('falls back to defaults and reports bad values, never fails', () => {
    const { profile, warnings } = parseProfile(
      'id: bad\nname: Bad\nlanguage: fr\ntext:\n  spaceInsideQuotes: huge\n  highPunctuation: { chars: 5 }\nlayout:\n  size: -4\n  justified: maybe\n',
    );
    expect(profile.text.spaceInsideQuotes).toBe('none');
    expect(profile.layout.size).toBe(24);
    expect(profile.layout.justified).toBe(false);
    expect(warnings.length).toBeGreaterThanOrEqual(4);
  });

  it('survives broken YAML and non-mapping content', () => {
    expect(parseProfile('a: [unclosed').warnings[0]).toMatch(/not valid YAML/);
    expect(parseProfile('- just\n- a list').warnings).toContain('the file is not a mapping');
    expect(parseProfile('').profile.id).toBe('unnamed');
  });
});
