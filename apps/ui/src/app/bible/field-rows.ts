import { SHEET_FIELDS, type FieldDef, type SheetType } from '@wyon/core';

/** Fields that the sheet page shows side by side, row by row. A type without rows flows in an automatic grid. */
export const SHEET_FIELD_ROWS: Partial<Record<SheetType, readonly (readonly string[])[]>> = {
  character: [
    ['identities'],
    ['role', 'goals'],
    ['occupation', 'personality', 'fears'],
    ['age', 'birthDate', 'deathDate'],
    ['height', 'eyes', 'hair'],
    ['backstory', 'distinguishingMarks'],
  ],
  place: [['placeType', 'parent'], ['description'], ['sizeAndAspect', 'mood'], ['landmarks', 'history']],
  object: [['description', 'history'], ['currentOwner', 'powers', 'plotImportance']],
  organization: [['members', 'allies', 'enemies'], ['hierarchy', 'places'], ['history', 'purpose']],
  event: [['date', 'same-time'], ['before', 'after'], ['place', 'characters'], ['causes', 'consequences']],
  environment: [['nature', 'description'], ['rules', 'dependents']],
  documentation: [['docType', 'summary'], ['provenance', 'media', 'related']],
};

export interface FieldRow {
  readonly fields: readonly FieldDef[];
  /** No fixed layout: as many columns as fit. */
  readonly auto: boolean;
}

export function fieldRows(type: SheetType): readonly FieldRow[] {
  const defs = SHEET_FIELDS[type];
  const rows = SHEET_FIELD_ROWS[type];
  if (!rows) {
    return defs.length > 0 ? [{ fields: defs, auto: true }] : [];
  }
  return rows.map((names) => ({ fields: names.map((name) => defs.find((d) => d.name === name)!), auto: false }));
}
