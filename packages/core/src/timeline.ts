import { DateInterval, isBefore, parsePartialDate } from './dates';

/**
 * One element on the chronological timeline. Order can come from relations ("after X"),
 * from a date, or from both. Relations are written in BOTH entries (see {@link setRelation}).
 */
export interface TimelineEntry {
  readonly id: string;
  readonly title: string;
  /** `YYYY`, `YYYY-MM` or `YYYY-MM-DD`. Optional. */
  readonly date?: string;
  readonly after?: readonly string[];
  readonly before?: readonly string[];
  readonly sameTime?: readonly string[];
}

export type TimelineIssueKind =
  | 'missing-reverse'
  | 'unknown-reference'
  | 'self-reference'
  | 'invalid-date'
  | 'date-contradiction'
  | 'cycle';

export interface TimelineIssue {
  readonly kind: TimelineIssueKind;
  readonly ids: readonly string[];
}

export interface TimelineLayout {
  /** Entries grouped by column, in time order. Same-time entries share a column. */
  readonly columns: readonly (readonly string[])[];
  readonly columnOf: ReadonlyMap<string, number>;
  readonly issues: readonly TimelineIssue[];
}

interface Parsed {
  readonly entries: readonly TimelineEntry[];
  readonly index: ReadonlyMap<string, number>;
  readonly dates: readonly (DateInterval | null)[];
  /** `before[i]` lists entries that come strictly after entry i. */
  readonly edges: readonly (readonly [number, number])[];
  readonly sameTimePairs: readonly (readonly [number, number])[];
  readonly issues: TimelineIssue[];
}

function pairKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

/** Reads relations from both sides (tolerant: one declared side is enough) and reports asymmetries. */
function parse(entries: readonly TimelineEntry[]): Parsed {
  const index = new Map(entries.map((e, i) => [e.id, i]));
  const issues: TimelineIssue[] = [];
  const dates = entries.map((e) => {
    if (e.date === undefined) {
      return null;
    }
    const parsed = parsePartialDate(e.date);
    if (!parsed) {
      issues.push({ kind: 'invalid-date', ids: [e.id] });
    }
    return parsed;
  });

  const edgeSet = new Set<string>();
  const edges: [number, number][] = [];
  const sameSet = new Set<string>();
  const sameTimePairs: [number, number][] = [];
  const reported = new Set<string>();

  const reportOnce = (kind: TimelineIssueKind, a: string, b: string): void => {
    const key = `${kind}|${pairKey(a, b)}`;
    if (!reported.has(key)) {
      reported.add(key);
      issues.push({ kind, ids: a === b ? [a] : [a, b] });
    }
  };

  const addEdge = (from: string, to: string): void => {
    const key = `${from}>${to}`;
    if (!edgeSet.has(key)) {
      edgeSet.add(key);
      edges.push([index.get(from)!, index.get(to)!]);
    }
  };

  const check = (owner: TimelineEntry, other: string, kind: 'after' | 'before' | 'same'): boolean => {
    if (other === owner.id) {
      reportOnce('self-reference', owner.id, owner.id);
      return false;
    }
    const target = index.get(other);
    if (target === undefined) {
      reportOnce('unknown-reference', owner.id, other);
      return false;
    }
    const mirror = entries[target];
    const declaredBack =
      kind === 'after' ? mirror.before?.includes(owner.id) : kind === 'before' ? mirror.after?.includes(owner.id) : mirror.sameTime?.includes(owner.id);
    if (!declaredBack) {
      reportOnce('missing-reverse', owner.id, other);
    }
    return true;
  };

  for (const entry of entries) {
    for (const other of entry.after ?? []) {
      if (check(entry, other, 'after')) {
        addEdge(other, entry.id);
      }
    }
    for (const other of entry.before ?? []) {
      if (check(entry, other, 'before')) {
        addEdge(entry.id, other);
      }
    }
    for (const other of entry.sameTime ?? []) {
      if (check(entry, other, 'same')) {
        const key = pairKey(entry.id, other);
        if (!sameSet.has(key)) {
          sameSet.add(key);
          sameTimePairs.push([index.get(entry.id)!, index.get(other)!]);
        }
      }
    }
  }
  return { entries, index, dates, edges, sameTimePairs, issues };
}

/** Iterative Tarjan: strongly connected components, emitted sinks first. */
function stronglyConnected(count: number, adjacency: readonly (readonly number[])[]): number[][] {
  const order = new Array<number>(count).fill(-1);
  const low = new Array<number>(count).fill(0);
  const onStack = new Array<boolean>(count).fill(false);
  const stack: number[] = [];
  const result: number[][] = [];
  let counter = 0;

  for (let start = 0; start < count; start++) {
    if (order[start] !== -1) {
      continue;
    }
    const work: [number, number][] = [[start, 0]];
    order[start] = low[start] = counter++;
    stack.push(start);
    onStack[start] = true;
    while (work.length > 0) {
      const frame = work[work.length - 1];
      const v = frame[0];
      if (frame[1] < adjacency[v].length) {
        const w = adjacency[v][frame[1]++];
        if (order[w] === -1) {
          order[w] = low[w] = counter++;
          stack.push(w);
          onStack[w] = true;
          work.push([w, 0]);
        } else if (onStack[w]) {
          low[v] = Math.min(low[v], order[w]);
        }
      } else {
        if (low[v] === order[v]) {
          const component: number[] = [];
          let w: number;
          do {
            w = stack.pop()!;
            onStack[w] = false;
            component.push(w);
          } while (w !== v);
          result.push(component);
        }
        work.pop();
        if (work.length > 0) {
          const parent = work[work.length - 1][0];
          low[parent] = Math.min(low[parent], low[v]);
        }
      }
    }
  }
  return result;
}

/**
 * Computes the chronological columns. Never throws: cycles and contradictions are reported as
 * issues and the layout still places every entry.
 *
 * Order comes from declared relations plus the dates: when two entries both have dates and one
 * ends strictly before the other starts, that order is certain. Overlapping dates give no order.
 */
export function layoutTimeline(entries: readonly TimelineEntry[]): TimelineLayout {
  const parsed = parse(entries);
  const { index, dates, sameTimePairs } = parsed;
  const issues = [...parsed.issues];
  const count = entries.length;

  // Same-time entries are merged into one node.
  const parent = Array.from({ length: count }, (_, i) => i);
  const find = (x: number): number => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };
  for (const [a, b] of sameTimePairs) {
    parent[find(a)] = find(b);
  }

  // Declared relations that contradict the dates are reported and win over date-derived edges.
  const contradicted = new Set<string>();
  for (const [a, b] of parsed.edges) {
    const da = dates[a];
    const db = dates[b];
    if (da && db && isBefore(db, da)) {
      issues.push({ kind: 'date-contradiction', ids: [entries[a].id, entries[b].id] });
      contradicted.add(`${a}>${b}`);
      contradicted.add(`${b}>${a}`);
    }
  }
  for (const [a, b] of sameTimePairs) {
    const da = dates[a];
    const db = dates[b];
    if (da && db && (isBefore(da, db) || isBefore(db, da))) {
      issues.push({ kind: 'date-contradiction', ids: [entries[a].id, entries[b].id] });
    }
  }

  const nodeEdges = new Set<string>();
  const add = (a: number, b: number): void => {
    const ga = find(a);
    const gb = find(b);
    if (ga === gb) {
      issues.push({ kind: 'cycle', ids: [entries[a].id, entries[b].id] });
      return;
    }
    nodeEdges.add(`${ga}>${gb}`);
  };
  for (const [a, b] of parsed.edges) {
    add(a, b);
  }
  const dated = entries.map((_, i) => i).filter((i) => dates[i] !== null);
  for (const a of dated) {
    for (const b of dated) {
      if (a !== b && isBefore(dates[a]!, dates[b]!) && !contradicted.has(`${a}>${b}`)) {
        const ga = find(a);
        const gb = find(b);
        if (ga !== gb) {
          nodeEdges.add(`${ga}>${gb}`);
        }
      }
    }
  }

  const adjacency: number[][] = Array.from({ length: count }, () => []);
  for (const key of nodeEdges) {
    const [from, to] = key.split('>').map(Number);
    adjacency[from].push(to);
  }
  const roots = entries.map((_, i) => i).filter((i) => find(i) === i);
  const compact = new Map(roots.map((r, i) => [r, i]));
  const compactAdj = roots.map((r) => adjacency[r].map((t) => compact.get(t)!));

  // Cycles collapse into one node so every entry still gets a column.
  const components = stronglyConnected(roots.length, compactAdj);
  const componentOf = new Array<number>(roots.length);
  components.forEach((component, ci) => component.forEach((n) => (componentOf[n] = ci)));
  for (const component of components) {
    if (component.length > 1) {
      const ids = entries.filter((_, i) => component.includes(compact.get(find(i))!)).map((e) => e.id);
      issues.push({ kind: 'cycle', ids });
    }
  }

  // Longest-path rank over the condensation, sources first (Tarjan emits sinks first).
  const rank = new Array<number>(components.length).fill(0);
  for (let ci = components.length - 1; ci >= 0; ci--) {
    for (const n of components[ci]) {
      for (const t of compactAdj[n]) {
        const cj = componentOf[t];
        if (cj !== ci) {
          rank[cj] = Math.max(rank[cj], rank[ci] + 1);
        }
      }
    }
  }

  const columnsMap = new Map<number, number[]>();
  entries.forEach((_, i) => {
    const r = rank[componentOf[compact.get(find(i))!]];
    columnsMap.set(r, [...(columnsMap.get(r) ?? []), i]);
  });
  const used = [...columnsMap.keys()].sort((a, b) => a - b);
  const columnOf = new Map<string, number>();
  const columns = used.map((r, columnIndex) => {
    const members = columnsMap.get(r)!;
    members.sort((a, b) => {
      const da = dates[a]?.start ?? Number.POSITIVE_INFINITY;
      const db = dates[b]?.start ?? Number.POSITIVE_INFINITY;
      return da - db || entries[a].title.localeCompare(entries[b].title);
    });
    members.forEach((m) => columnOf.set(entries[m].id, columnIndex));
    return members.map((m) => entries[m].id);
  });

  void index;
  return { columns, columnOf, issues };
}

// ---------- edits (pure): every relation is written in both entries ----------

function unique(list: readonly string[] | undefined, add: string): string[] {
  return [...new Set([...(list ?? []), add])];
}

type RelationKind = 'before' | 'after' | 'same-time';

/** "a <kind> b": writes the relation in both entries. */
export function setRelation(entries: readonly TimelineEntry[], a: string, kind: RelationKind, b: string): TimelineEntry[] {
  if (a === b) {
    return [...entries];
  }
  return entries.map((entry) => {
    if (entry.id === a) {
      if (kind === 'before') return { ...entry, before: unique(entry.before, b) };
      if (kind === 'after') return { ...entry, after: unique(entry.after, b) };
      return { ...entry, sameTime: unique(entry.sameTime, b) };
    }
    if (entry.id === b) {
      if (kind === 'before') return { ...entry, after: unique(entry.after, a) };
      if (kind === 'after') return { ...entry, before: unique(entry.before, a) };
      return { ...entry, sameTime: unique(entry.sameTime, a) };
    }
    return entry;
  });
}

/** Removes every relation of an entry, on both sides. */
export function clearRelations(entries: readonly TimelineEntry[], id: string): TimelineEntry[] {
  const strip = (list: readonly string[] | undefined): string[] | undefined => list?.filter((x) => x !== id);
  return entries.map((entry) =>
    entry.id === id
      ? { ...entry, after: [], before: [], sameTime: [] }
      : { ...entry, after: strip(entry.after), before: strip(entry.before), sameTime: strip(entry.sameTime) },
  );
}

/** Drop gesture: puts `id` right after `previous` and right before `next` (either may be null). */
export function placeBetween(
  entries: readonly TimelineEntry[],
  id: string,
  previous: string | null,
  next: string | null,
): TimelineEntry[] {
  let result = clearRelations(entries, id);
  if (previous) {
    result = setRelation(result, id, 'after', previous);
  }
  if (next) {
    result = setRelation(result, id, 'before', next);
  }
  return result;
}

/** Adds the missing side of one-sided relations. Never deletes anything. */
export function repairTimeline(entries: readonly TimelineEntry[]): TimelineEntry[] {
  let result = [...entries];
  for (const entry of entries) {
    for (const other of entry.after ?? []) {
      result = setRelation(result, entry.id, 'after', other);
    }
    for (const other of entry.before ?? []) {
      result = setRelation(result, entry.id, 'before', other);
    }
    for (const other of entry.sameTime ?? []) {
      result = setRelation(result, entry.id, 'same-time', other);
    }
  }
  const known = new Set(entries.map((e) => e.id));
  return result.map((e) => ({
    ...e,
    after: e.after?.filter((x) => known.has(x) && x !== e.id),
    before: e.before?.filter((x) => known.has(x) && x !== e.id),
    sameTime: e.sameTime?.filter((x) => known.has(x) && x !== e.id),
  }));
}
