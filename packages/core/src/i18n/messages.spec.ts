import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LANGUAGES } from '../../test/language-helpers';
import { createTranslator, formatMessage } from './messages';

const ui = (code: string): Record<string, string> => JSON.parse(readFileSync(join(LANGUAGES, code, 'ui.json'), 'utf8'));

describe('formatMessage', () => {
  it('substitutes placeholders and leaves unknown ones', () => {
    expect(formatMessage('Hello {name}, {missing}', { name: 'Marie' })).toBe('Hello Marie, {missing}');
  });

  it('chooses plural branches, exact values first', () => {
    const m = '{count, plural, =0 {No texts} one {# text} other {# texts}}';
    expect(formatMessage(m, { count: 0 }, 'en')).toBe('No texts');
    expect(formatMessage(m, { count: 1 }, 'en')).toBe('1 text');
    expect(formatMessage(m, { count: 5 }, 'en')).toBe('5 texts');
  });

  it('follows the plural rules of the locale (French: 0 and 1 are singular)', () => {
    const m = '{count, plural, one {# texte} other {# textes}}';
    expect(formatMessage(m, { count: 0 }, 'fr')).toBe('0 texte');
    expect(formatMessage(m, { count: 2 }, 'fr')).toBe('2 textes');
  });

  it('keeps text around a plural and tolerates unbalanced braces', () => {
    expect(formatMessage('Total: {n, plural, one {# item} other {# items}}.', { n: 2 }, 'en')).toBe('Total: 2 items.');
    expect(formatMessage('broken {oops', {})).toBe('broken {oops');
  });
});

describe('createTranslator', () => {
  it('translates with the starter packs, falls back, then to the key', () => {
    const t = createTranslator(ui('fr'), 'fr', ui('en-GB'));
    expect(t('menu.file')).toBe('Fichier');
    expect(t('texts.count', { count: 0 })).toBe('Aucun texte');
    expect(t('texts.count', { count: 3 })).toBe('3 textes');
    expect(createTranslator({}, 'fr', ui('en-GB'))('menu.file')).toBe('File');
    expect(t('unknown.key')).toBe('unknown.key');
  });

  it('every starter pack has the same keys', () => {
    const keys = Object.keys(ui('fr')).sort();
    expect(Object.keys(ui('en-GB')).sort()).toEqual(keys);
    expect(Object.keys(ui('en-US')).sort()).toEqual(keys);
  });
});
