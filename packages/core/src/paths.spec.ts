import { describe, expect, it } from 'vitest';
import { dirname, joinPath, normalizeProjectPath, slugify } from './paths';

describe('normalizeProjectPath', () => {
  it('normalises harmless paths', () => {
    expect(normalizeProjectPath('fiches/a.md')).toBe('fiches/a.md');
    expect(normalizeProjectPath('./fiches//a.md')).toBe('fiches/a.md');
    expect(normalizeProjectPath('fiches/')).toBe('fiches');
    expect(normalizeProjectPath('')).toBe('');
    expect(normalizeProjectPath('.')).toBe('');
  });

  it.each(['../x', 'a/../../x', '/etc/passwd', 'C:/x', 'a\\b', 'a/..', 'x\0y'])('refuses %j', (path) => {
    expect(() => normalizeProjectPath(path)).toThrow(/leaves the project folder/);
  });
});

describe('path helpers', () => {
  it('dirname and joinPath', () => {
    expect(dirname('a/b/c.md')).toBe('a/b');
    expect(dirname('c.md')).toBe('');
    expect(joinPath('', 'c.md')).toBe('c.md');
    expect(joinPath('a', 'c.md')).toBe('a/c.md');
  });

  it('slugify strips accents and symbols and never returns an empty name', () => {
    expect(slugify('Chapitre Premier : l\'Été')).toBe('chapitre-premier-l-ete');
    expect(slugify('***')).toBe('untitled');
    expect(slugify('', 'x')).toBe('x');
    expect(slugify('a'.repeat(100)).length).toBeLessThanOrEqual(60);
  });
});
