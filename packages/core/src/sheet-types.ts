import { parsePartialDate } from './dates';

export const SHEET_TYPES = [
  'character',
  'place',
  'object',
  'organization',
  'event',
  'idea',
  'environment',
  'documentation',
] as const;
export type SheetType = (typeof SHEET_TYPES)[number];

export type FieldKind =
  /** Free text. */
  | 'text'
  /** `YYYY`, `YYYY-MM` or `YYYY-MM-DD`. */
  | 'date'
  /** Identifier of a sheet. */
  | 'sheet'
  /** List of sheet identifiers. */
  | 'sheets'
  /** Identifier of a text. */
  | 'text-ref'
  /** List of text identifiers. */
  | 'texts'
  /** List of identifiers of sheets or texts (timeline relations). */
  | 'entities'
  /** One value among `values`. */
  | 'enum'
  /** Character identities (several names, nicknames with their context). */
  | 'identities'
  /** List of project-relative media paths. */
  | 'paths';

export interface FieldDef {
  readonly name: string;
  readonly kind: FieldKind;
  /** Allowed values of an `enum` field. */
  readonly values?: readonly string[];
  /** Contributes to the narrative consistency checks (marked (C) in sheet-types.md). */
  readonly consistency?: boolean;
}

const text = (name: string, consistency = false): FieldDef => ({ name, kind: 'text', ...(consistency ? { consistency } : {}) });

/** Suggested fields per type (docs/features/sheet-types.md). Every field is optional (D10). */
export const SHEET_FIELDS: Readonly<Record<SheetType, readonly FieldDef[]>> = {
  character: [
    { name: 'identities', kind: 'identities' },
    text('role'),
    text('goals'),
    text('occupation'),
    text('personality'),
    text('fears'),
    text('age', true),
    { name: 'birthDate', kind: 'date', consistency: true },
    { name: 'deathDate', kind: 'date', consistency: true },
    text('height', true),
    text('eyes', true),
    text('hair', true),
    text('backstory'),
    text('distinguishingMarks', true),
  ],
  place: [
    text('placeType'),
    { name: 'parent', kind: 'sheet' },
    text('description', true),
    text('sizeAndAspect', true),
    text('mood'),
    text('landmarks', true),
    text('history'),
  ],
  object: [
    text('description', true),
    text('history'),
    { name: 'currentOwner', kind: 'sheet', consistency: true },
    text('powers'),
    text('plotImportance'),
  ],
  organization: [
    { name: 'members', kind: 'sheets' },
    { name: 'allies', kind: 'sheets' },
    { name: 'enemies', kind: 'sheets' },
    text('hierarchy'),
    { name: 'places', kind: 'sheets' },
    text('history'),
    text('purpose'),
  ],
  event: [
    { name: 'date', kind: 'date', consistency: true },
    { name: 'same-time', kind: 'entities', consistency: true },
    { name: 'before', kind: 'entities', consistency: true },
    { name: 'after', kind: 'entities', consistency: true },
    { name: 'place', kind: 'sheet', consistency: true },
    { name: 'characters', kind: 'sheets' },
    text('causes'),
    text('consequences'),
  ],
  idea: [],
  environment: [
    text('nature'),
    text('description'),
    text('rules', true),
    { name: 'dependents', kind: 'sheets' },
  ],
  documentation: [
    { name: 'docType', kind: 'enum', values: ['source', 'reference', 'research'] },
    text('summary'),
    text('provenance'),
    { name: 'media', kind: 'paths' },
    { name: 'related', kind: 'sheets' },
  ],
};

export function isSheetType(value: unknown): value is SheetType {
  return typeof value === 'string' && (SHEET_TYPES as readonly string[]).includes(value);
}

export function fieldDefs(type: SheetType): readonly FieldDef[] {
  return SHEET_FIELDS[type];
}

export function findField(type: SheetType, name: string): FieldDef | undefined {
  return SHEET_FIELDS[type].find((f) => f.name === name);
}

function isStringList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((v) => typeof v === 'string' && v !== '');
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function optionalString(value: unknown): boolean {
  return value === undefined || typeof value === 'string';
}

function validIdentity(value: unknown): boolean {
  if (!isRecord(value)) {
    return false;
  }
  const { firstName, lastName, context, nicknames } = value;
  if (!optionalString(firstName) || !optionalString(lastName) || !optionalString(context)) {
    return false;
  }
  if (nicknames === undefined) {
    return true;
  }
  return Array.isArray(nicknames) && nicknames.every((n) => isRecord(n) && typeof n['name'] === 'string' && optionalString(n['context']));
}

/**
 * Returns null when `value` is an acceptable value for the field, else a short reason.
 * Does not check that referenced sheets or texts exist: that is the consistency check's job.
 */
export function fieldValueProblem(def: FieldDef, value: unknown): string | null {
  switch (def.kind) {
    case 'text':
      return typeof value === 'string' ? null : 'expected text';
    case 'date':
      return typeof value === 'string' && parsePartialDate(value) !== null ? null : 'expected YYYY, YYYY-MM or YYYY-MM-DD';
    case 'sheet':
    case 'text-ref':
      return typeof value === 'string' && value !== '' ? null : 'expected an identifier';
    case 'sheets':
    case 'texts':
    case 'entities':
      return isStringList(value) ? null : 'expected a list of identifiers';
    case 'enum':
      return typeof value === 'string' && (def.values ?? []).includes(value) ? null : `expected one of: ${(def.values ?? []).join(', ')}`;
    case 'identities':
      return Array.isArray(value) && value.every(validIdentity) ? null : 'expected a list of identities';
    case 'paths':
      return isStringList(value) ? null : 'expected a list of paths';
  }
}

/** Identifiers referenced by a field value (empty for kinds that do not reference anything). */
export function referencedIds(def: FieldDef, value: unknown): { sheets: string[]; texts: string[]; entities: string[] } {
  const result = { sheets: [] as string[], texts: [] as string[], entities: [] as string[] };
  if (fieldValueProblem(def, value) !== null) {
    return result;
  }
  if (def.kind === 'sheet') result.sheets.push(value as string);
  if (def.kind === 'sheets') result.sheets.push(...(value as string[]));
  if (def.kind === 'text-ref') result.texts.push(value as string);
  if (def.kind === 'texts') result.texts.push(...(value as string[]));
  if (def.kind === 'entities') result.entities.push(...(value as string[]));
  return result;
}
