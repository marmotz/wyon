import { SHEET_FIELDS } from '@wyon/core';
import { describe, expect, it } from 'vitest';
import { formatFieldValue, formatIdentity } from './field-format';

const identities = SHEET_FIELDS.character.find((f) => f.kind === 'identities')!;

describe('identity display', () => {
  it('writes the names then the nicknames in parentheses, without their context', () => {
    expect(formatIdentity({ firstName: 'Robert', lastName: 'JEAN', nicknames: [{ name: 'Bob' }, { name: 'Connard' }] })).toBe('Robert JEAN (Bob, Connard)');
    expect(formatIdentity({ firstName: 'Robert', lastName: 'JEAN' })).toBe('Robert JEAN');
  });

  it('keeps an identity that only has nicknames, and skips empty ones', () => {
    expect(formatIdentity({ nicknames: [{ name: 'Le tueur bourrin' }] })).toBe('(Le tueur bourrin)');
    expect(formatIdentity({ firstName: '', nicknames: [{ name: '' }] })).toBe('');
  });

  it('shows every identity of the field, separated by a slash', () => {
    const value = [
      { firstName: 'Robert', lastName: 'JEAN', context: 'Famille', nicknames: [{ name: 'Bob', context: 'Famille' }, { name: 'Connard', context: 'Boulot' }] },
      { firstName: '', nicknames: [{ name: 'Le tueur bourrin' }] },
      {},
    ];
    expect(formatFieldValue(identities, value, (id) => id)).toBe('Robert JEAN (Bob, Connard) / (Le tueur bourrin)');
  });
});
