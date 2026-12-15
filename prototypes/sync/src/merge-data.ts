import { diff3Merge } from 'node-diff3';

export interface DataConflict {
  readonly kind: 'data';
  /** Where in the document, e.g. `links[to=b].label`. */
  readonly path: string;
  readonly base: unknown;
  readonly mine: unknown;
  readonly theirs: unknown;
}

type Plain = Record<string, unknown>;
const isMap = (v: unknown): v is Plain => typeof v === 'object' && v !== null && !Array.isArray(v);
const isPrimitive = (v: unknown): boolean => v === null || ['string', 'number', 'boolean'].includes(typeof v);

export function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => deepEqual(v, b[i]));
  if (isMap(a) && isMap(b)) {
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length && keys.every((k) => k in b && deepEqual(a[k], b[k]));
  }
  return false;
}

/** The key that identifies the items of a list of maps (`id` or `to`), if every item has one. */
function identity(lists: readonly (readonly unknown[])[]): string | null {
  for (const key of ['id', 'to']) {
    if (lists.every((l) => l.every((item) => isMap(item) && typeof item[key] === 'string'))) return key;
  }
  return null;
}

const NONE = Symbol('absent');

function mergeValue(base: unknown, mine: unknown, theirs: unknown, path: string, conflicts: DataConflict[]): unknown {
  if (deepEqual(mine, theirs)) return mine;
  if (deepEqual(base, mine)) return theirs;
  if (deepEqual(base, theirs)) return mine;

  if (isMap(mine) && isMap(theirs)) {
    const b = isMap(base) ? base : {};
    const out: Plain = {};
    for (const key of [...Object.keys(mine), ...Object.keys(theirs).filter((k) => !(k in mine))]) {
      const m = key in mine ? mine[key] : NONE;
      const t = key in theirs ? theirs[key] : NONE;
      const o = key in b ? b[key] : NONE;
      const merged = mergeKey(o, m, t, path ? `${path}.${key}` : key, conflicts);
      if (merged !== NONE) out[key] = merged;
    }
    return out;
  }
  if (Array.isArray(mine) && Array.isArray(theirs)) {
    const b = Array.isArray(base) ? base : [];
    if ([mine, theirs, b].every((l) => l.every(isPrimitive))) {
      const blocks = diff3Merge(mine.map(String), b.map(String), theirs.map(String), { excludeFalseConflicts: true });
      if (blocks.every((x) => x.ok)) {
        const kinds = new Map<string, unknown>([...b, ...theirs, ...mine].map((v) => [String(v), v]));
        return blocks.flatMap((x) => x.ok!).map((s) => kinds.get(s));
      }
    } else {
      const key = identity([mine, theirs, b]);
      if (key) return mergeKeyed(key, b as Plain[], mine as Plain[], theirs as Plain[], path, conflicts);
    }
  }
  conflicts.push({ kind: 'data', path, base, mine, theirs });
  return mine;
}

/** A key may be absent on one side: deleted against modified is a conflict, deleted against untouched is a deletion. */
function mergeKey(base: unknown, mine: unknown, theirs: unknown, path: string, conflicts: DataConflict[]): unknown {
  if (mine === NONE || theirs === NONE) {
    const kept = mine === NONE ? theirs : mine;
    if (base === NONE) return kept;
    if (deepEqual(base, kept)) return NONE;
    conflicts.push({ kind: 'data', path, base, mine: mine === NONE ? undefined : mine, theirs: theirs === NONE ? undefined : theirs });
    return kept;
  }
  return mergeValue(base === NONE ? undefined : base, mine, theirs, path, conflicts);
}

function mergeKeyed(key: string, base: Plain[], mine: Plain[], theirs: Plain[], path: string, conflicts: DataConflict[]): Plain[] {
  const find = (list: Plain[], id: unknown): Plain | undefined => list.find((i) => i[key] === id);
  const ids = [...new Set([...mine.map((i) => i[key]), ...theirs.map((i) => i[key])])];
  const out: Plain[] = [];
  for (const id of ids) {
    const o = find(base, id);
    const m = find(mine, id);
    const t = find(theirs, id);
    const where = `${path}[${key}=${String(id)}]`;
    if (m && t) {
      out.push(mergeValue(o, m, t, where, conflicts) as Plain);
    } else {
      const kept = m ?? t!;
      if (!o) out.push(kept); // added on one side only
      else if (!deepEqual(o, kept)) {
        conflicts.push({ kind: 'data', path: where, base: o, mine: m, theirs: t });
        out.push(kept); // modified on one side, deleted on the other: keep it, report it
      } // else deleted on one side, untouched on the other: deleted
    }
  }
  // items removed on both sides are simply gone; ids only in base are gone
  return out;
}

export interface DataMerge {
  readonly value: unknown;
  readonly conflicts: readonly DataConflict[];
}

export function mergeData(base: unknown, mine: unknown, theirs: unknown): DataMerge {
  const conflicts: DataConflict[] = [];
  const value = mergeValue(base, mine, theirs, '', conflicts);
  return { value, conflicts };
}
