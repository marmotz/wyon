import { describe, expect, it } from 'vitest';
import { SHEET_FIELDS, SHEET_TYPES, fieldDefs, fieldValueProblem, findField, isSheetType, referencedIds } from './sheet-types';

describe('sheet types (docs/features/sheet-types.md)', () => {
  it('has the eight types, each with a field list, and no duplicate field names', () => {
    expect([...SHEET_TYPES]).toEqual(['character', 'place', 'object', 'organization', 'event', 'idea', 'environment', 'documentation']);
    for (const type of SHEET_TYPES) {
      const names = fieldDefs(type).map((f) => f.name);
      expect(new Set(names).size).toBe(names.length);
    }
    expect(SHEET_FIELDS.idea).toEqual([]);
  });

  it('knows the type guard and field lookup', () => {
    expect(isSheetType('place')).toBe(true);
    expect(isSheetType('spaceship')).toBe(false);
    expect(isSheetType(3)).toBe(false);
    expect(findField('place', 'parent')?.kind).toBe('sheet');
    expect(findField('place', 'nope')).toBeUndefined();
  });

  it('validates each kind of value', () => {
    const f = (type: Parameters<typeof findField>[0], name: string) => findField(type, name)!;
    expect(fieldValueProblem(f('character', 'role'), 'lead')).toBeNull();
    expect(fieldValueProblem(f('character', 'role'), 3)).toMatch(/text/);
    expect(fieldValueProblem(f('character', 'birthDate'), '1950-03')).toBeNull();
    expect(fieldValueProblem(f('character', 'birthDate'), '1950-13')).toMatch(/YYYY/);
    expect(fieldValueProblem(f('character', 'birthDate'), 1950)).toMatch(/YYYY/);
    expect(fieldValueProblem(f('place', 'parent'), 'x')).toBeNull();
    expect(fieldValueProblem(f('place', 'parent'), '')).toMatch(/identifier/);
    expect(fieldValueProblem(f('organization', 'members'), ['a', 'b'])).toBeNull();
    expect(fieldValueProblem(f('organization', 'members'), 'a')).toMatch(/list/);
    expect(fieldValueProblem(f('event', 'after'), ['a'])).toBeNull();
    expect(fieldValueProblem(f('documentation', 'docType'), 'source')).toBeNull();
    expect(fieldValueProblem(f('documentation', 'docType'), 'novel')).toMatch(/one of/);
    expect(fieldValueProblem(f('documentation', 'media'), ['medias/a.png'])).toBeNull();
    expect(fieldValueProblem(f('documentation', 'media'), [1])).toMatch(/list/);
  });

  it('validates identities with nicknames and their context', () => {
    const def = findField('character', 'identities')!;
    expect(fieldValueProblem(def, [{ firstName: 'Robert', lastName: 'Machin', nicknames: [{ name: 'Bobby', context: 'family' }, { name: 'The village killer' }], context: 'real' }])).toBeNull();
    expect(fieldValueProblem(def, [{ firstName: 3 }])).toMatch(/identities/);
    expect(fieldValueProblem(def, [{ nicknames: [{ context: 'x' }] }])).toMatch(/identities/);
    expect(fieldValueProblem(def, 'x')).toMatch(/identities/);
  });

  it('lists the identifiers a value references', () => {
    expect(referencedIds(findField('place', 'parent')!, 'p')).toEqual({ sheets: ['p'], texts: [], entities: [] });
    expect(referencedIds(findField('event', 'after')!, ['a', 'b'])).toEqual({ sheets: [], texts: [], entities: ['a', 'b'] });
    expect(referencedIds(findField('place', 'parent')!, 3)).toEqual({ sheets: [], texts: [], entities: [] });
    expect(referencedIds(findField('place', 'history')!, 'x')).toEqual({ sheets: [], texts: [], entities: [] });
  });
});
