import { describe, expect, it } from 'vitest';
import { recheckSpelling, type Checkable } from './spelling-recheck';

/** A field recording the values given to `spellcheck`. */
function fakeField(attribute: string | null) {
  const changes: boolean[] = [];
  let current = attribute;
  const field: Checkable = {
    get spellcheck() {
      return current !== 'false';
    },
    set spellcheck(value) {
      changes.push(value);
      current = String(value);
    },
    getAttribute: () => current,
    setAttribute: (_name, value) => void (current = value),
    removeAttribute: () => void (current = null),
  };
  return { field, changes, attribute: () => current };
}

describe('recheckSpelling', () => {
  it('turns spell checking off and on, leaving the attribute as it was', () => {
    for (const attribute of [null, 'true', '']) {
      const fake = fakeField(attribute);
      recheckSpelling(fake.field);
      expect(fake.changes).toEqual([false, true]);
      expect(fake.attribute()).toBe(attribute);
    }
  });

  it('leaves alone a field that is not checked, or no field', () => {
    const fake = fakeField('false');
    recheckSpelling(fake.field);
    recheckSpelling(null);
    expect(fake.changes).toEqual([]);
  });
});
