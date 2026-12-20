import { SHEET_FIELDS, SHEET_TYPES } from '@wyon/core';
import { describe, expect, it } from 'vitest';
import { SHEET_FIELD_ROWS, fieldRows } from './field-rows';

describe('field rows', () => {
  it('shows every field of a type once, in the order of the core', () => {
    for (const type of SHEET_TYPES) {
      const shown = fieldRows(type).flatMap((row) => row.fields.map((f) => f.name));
      expect(shown, type).toEqual(SHEET_FIELDS[type].map((f) => f.name));
    }
  });

  it('lays out the rows of a character, and leaves a type without fields empty', () => {
    expect(SHEET_FIELD_ROWS.character?.[2]).toEqual(['occupation', 'personality', 'fears']);
    expect(fieldRows('character').every((row) => !row.auto)).toBe(true);
    expect(fieldRows('event')[1]?.fields.map((f) => f.name)).toEqual(['before', 'after']);
    expect(fieldRows('idea')).toEqual([]);
  });
});
