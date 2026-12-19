import { SHEET_FIELDS, isSheetType, type FieldDef, type Sheet } from '@wyon/core';
import { formatDate } from '../shared/ui/date-format';

export interface DisplayField {
  readonly def: FieldDef;
  readonly text: string;
}

interface IdentityValue {
  firstName?: string;
  lastName?: string;
  nicknames?: { name?: string }[];
}

/** `Robert JEAN (Bob, Connard)`: the names, then the nicknames without their context. */
export function formatIdentity(identity: IdentityValue): string {
  const name = [identity.firstName, identity.lastName].filter(Boolean).join(' ');
  const nicknames = (identity.nicknames ?? []).map((n) => n.name).filter(Boolean);
  return [name, nicknames.length > 0 ? `(${nicknames.join(', ')})` : ''].filter(Boolean).join(' ');
}

/** Readable form of a field value; ids are replaced by titles when `titleOf` knows them. */
export function formatFieldValue(def: FieldDef, value: unknown, titleOf: (id: string) => string, locale = 'en-GB'): string {
  switch (def.kind) {
    case 'date':
      return typeof value === 'string' ? formatDate(value, locale) : '';
    case 'sheet':
    case 'text-ref':
      return typeof value === 'string' ? titleOf(value) : '';
    case 'sheets':
    case 'texts':
    case 'entities':
    case 'paths':
      return Array.isArray(value) ? value.map((v) => titleOf(String(v))).join(', ') : '';
    case 'identities':
      return Array.isArray(value) ? value.map(formatIdentity).filter(Boolean).join(' / ') : '';
    default:
      return typeof value === 'string' ? value : '';
  }
}

/** The fields of a sheet that have a value, in the order of its type. */
export function filledFields(sheet: Sheet, titleOf: (id: string) => string, locale = 'en-GB'): DisplayField[] {
  if (!isSheetType(sheet.type)) {
    return [];
  }
  return SHEET_FIELDS[sheet.type]
    .map((def) => ({ def, text: formatFieldValue(def, sheet.fields[def.name], titleOf, locale) }))
    .filter((f) => f.text !== '');
}

const isEmptyText = (v: unknown): boolean => v === undefined || v === null || v === '';

/**
 * Value ready to be written: empty strings and empty identities disappear, so the strict core accepts it.
 * Returns undefined for "no value".
 */
export function cleanFieldValue(def: FieldDef, value: unknown): unknown {
  if (isEmptyText(value)) {
    return undefined;
  }
  if (def.kind === 'identities' && Array.isArray(value)) {
    const identities = value
      .map((raw: Record<string, unknown>) => {
        const nicknames = (Array.isArray(raw['nicknames']) ? (raw['nicknames'] as Record<string, unknown>[]) : [])
          .filter((n) => !isEmptyText(n['name']))
          .map((n) => (isEmptyText(n['context']) ? { name: n['name'] } : { name: n['name'], context: n['context'] }));
        const entry: Record<string, unknown> = {};
        for (const key of ['firstName', 'lastName', 'context']) {
          if (!isEmptyText(raw[key])) entry[key] = raw[key];
        }
        if (nicknames.length > 0) entry['nicknames'] = nicknames;
        return entry;
      })
      .filter((i) => Object.keys(i).length > 0);
    return identities.length === 0 ? undefined : identities;
  }
  if (Array.isArray(value) && value.length === 0) {
    return undefined;
  }
  return value;
}

/** Structural equality of two field values (plain JSON data). */
export function sameValue(a: unknown, b: unknown): boolean {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}
