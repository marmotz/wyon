import { parse } from 'yaml';
import { dumpYaml } from './front-matter';
import { WyonError } from './errors';
import { withExtra, type ReadIssue } from './entity';

export const PLAN_VERSION = 1;

/** A group of sections and texts (D62). Nests without limit. Its data lives in plan.yaml. */
export interface PlanSection {
  readonly kind: 'section';
  readonly id: string;
  readonly title: string;
  /** Free label ("part", "chapter"): changes no behaviour (D68). */
  readonly label?: string;
  readonly summary?: string;
  readonly notes?: string;
  readonly children: readonly PlanNode[];
  readonly extra: Readonly<Record<string, unknown>>;
}

/** A leaf: a text, identified by its id. Its content lives in its own file. */
export interface PlanTextRef {
  readonly kind: 'text';
  readonly id: string;
}

export type PlanNode = PlanSection | PlanTextRef;

/**
 * The hierarchy of sections and texts (T11). Its depth-first order IS the narrative order (T18);
 * the chronological order comes from the relations and dates of the entities (T17).
 */
export interface Plan {
  readonly version: number;
  readonly items: readonly PlanNode[];
  readonly extra: Readonly<Record<string, unknown>>;
  readonly readIssues: readonly ReadIssue[];
}

export function emptyPlan(): Plan {
  return { version: PLAN_VERSION, items: [], extra: {}, readIssues: [] };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseItems(value: unknown, issues: ReadIssue[], where: string): PlanNode[] {
  if (value === undefined || value === null) {
    return [];
  }
  if (!Array.isArray(value)) {
    issues.push({ field: where, reason: 'expected a list' });
    return [];
  }
  const nodes: PlanNode[] = [];
  for (const item of value) {
    if (!isRecord(item)) {
      issues.push({ field: where, reason: 'an entry that is not a mapping was ignored' });
      continue;
    }
    if (typeof item['text'] === 'string' && item['text'] !== '') {
      nodes.push({ kind: 'text', id: item['text'] });
    } else if (typeof item['section'] === 'string' && item['section'] !== '') {
      const { section, title, label, summary, notes, items, ...extra } = item;
      const own = (key: string, v: unknown): { [k: string]: string } => {
        if (v === undefined || v === null) return {};
        if (typeof v === 'string') return { [key]: v };
        issues.push({ field: `${where}/${section as string}.${key}`, reason: 'expected text' });
        extra[key] = v;
        return {};
      };
      nodes.push({
        kind: 'section',
        id: section as string,
        title: typeof title === 'string' ? title : '',
        ...own('label', label),
        ...own('summary', summary),
        ...own('notes', notes),
        children: parseItems(items, issues, `${where}/${section as string}`),
        extra,
      });
    } else {
      issues.push({ field: where, reason: 'an entry that is neither a section nor a text was ignored' });
    }
  }
  return nodes;
}

/** Reads plan.yaml. Tolerant: unreadable entries are reported and skipped, unknown keys kept. */
export function parsePlan(source: string): Plan {
  let data: unknown;
  try {
    data = parse(source);
  } catch {
    return { ...emptyPlan(), readIssues: [{ field: 'plan.yaml', reason: 'not valid YAML' }] };
  }
  if (data === null || data === undefined) {
    return emptyPlan();
  }
  if (!isRecord(data)) {
    return { ...emptyPlan(), readIssues: [{ field: 'plan.yaml', reason: 'expected a mapping' }] };
  }
  const issues: ReadIssue[] = [];
  const { version, items, ...extra } = data;
  const parsedVersion = typeof version === 'number' ? version : PLAN_VERSION;
  return { version: parsedVersion, items: parseItems(items, issues, 'items'), extra, readIssues: issues };
}

function nodeData(node: PlanNode): Record<string, unknown> {
  if (node.kind === 'text') {
    return { text: node.id };
  }
  return withExtra(
    {
      section: node.id,
      title: node.title === '' ? undefined : node.title,
      label: node.label,
      summary: node.summary,
      notes: node.notes,
      items: node.children.length === 0 ? undefined : node.children.map(nodeData),
    },
    node.extra,
  );
}

/** Deterministic plan.yaml (T40). */
export function serializePlan(plan: Plan): string {
  return dumpYaml(withExtra({ version: plan.version, items: plan.items.length === 0 ? [] : plan.items.map(nodeData) }, plan.extra));
}

// ---------- pure queries ----------

export interface Located {
  readonly node: PlanNode;
  /** Id of the containing section, null at the root. */
  readonly parentId: string | null;
  readonly index: number;
}

/** First occurrence of `id` in depth-first order. */
export function locate(items: readonly PlanNode[], id: string, parentId: string | null = null): Located | null {
  for (let index = 0; index < items.length; index++) {
    const node = items[index];
    if (node.id === id) {
      return { node, parentId, index };
    }
    if (node.kind === 'section') {
      const inside = locate(node.children, id, node.id);
      if (inside) {
        return inside;
      }
    }
  }
  return null;
}

/** Every node with its parent and depth, in depth-first (narrative) order. */
export function flattenPlan(items: readonly PlanNode[], parentId: string | null = null, depth = 0): { node: PlanNode; parentId: string | null; depth: number }[] {
  return items.flatMap((node) => [
    { node, parentId, depth },
    ...(node.kind === 'section' ? flattenPlan(node.children, node.id, depth + 1) : []),
  ]);
}

/** Text ids in narrative order (T18), each once. */
export function narrativeOrder(plan: Plan): string[] {
  const seen = new Set<string>();
  const order: string[] = [];
  for (const { node } of flattenPlan(plan.items)) {
    if (node.kind === 'text' && !seen.has(node.id)) {
      seen.add(node.id);
      order.push(node.id);
    }
  }
  return order;
}

function descendantIds(node: PlanNode): Set<string> {
  return new Set(flattenPlan(node.kind === 'section' ? node.children : []).map((e) => e.node.id));
}

// ---------- pure edits (never mutate their input) ----------

function insertAt<T>(list: readonly T[], item: T, index?: number): T[] {
  const at = index === undefined ? list.length : Math.max(0, Math.min(index, list.length));
  return [...list.slice(0, at), item, ...list.slice(at)];
}

function insertInto(items: readonly PlanNode[], node: PlanNode, parentId: string | null, index?: number): PlanNode[] {
  if (parentId === null) {
    return insertAt(items, node, index);
  }
  return items.map((n) => {
    if (n.kind !== 'section') return n;
    if (n.id === parentId) return { ...n, children: insertAt(n.children, node, index) };
    return { ...n, children: insertInto(n.children, node, parentId, index) };
  });
}

/** Inserts a node under a section (null = root) at `index` (default: the end). */
export function insertNode(plan: Plan, node: PlanNode, parentId: string | null, index?: number): Plan {
  if (parentId !== null) {
    const parent = locate(plan.items, parentId);
    if (!parent || parent.node.kind !== 'section') {
      throw new WyonError('not-found', `no section ${parentId}`);
    }
  }
  return { ...plan, items: insertInto(plan.items, node, parentId, index) };
}

function removeFrom(items: readonly PlanNode[], id: string, done: { value: boolean }): PlanNode[] {
  const result: PlanNode[] = [];
  for (const node of items) {
    if (!done.value && node.id === id) {
      done.value = true;
      continue;
    }
    result.push(node.kind === 'section' && !done.value ? { ...node, children: removeFrom(node.children, id, done) } : node);
  }
  return result;
}

/** Removes the first occurrence of a node (with its descendants). */
export function removeNode(plan: Plan, id: string): Plan {
  return { ...plan, items: removeFrom(plan.items, id, { value: false }) };
}

/**
 * Moves a node under `parentId` (null = root) so that it ends at `index` among its new siblings
 * (default: the end). A section cannot move into itself or its descendants.
 */
export function moveNode(plan: Plan, id: string, parentId: string | null, index?: number): Plan {
  const found = locate(plan.items, id);
  if (!found) {
    throw new WyonError('not-found', `not in the plan: ${id}`);
  }
  if (parentId !== null) {
    if (parentId === id || descendantIds(found.node).has(parentId)) {
      throw new WyonError('invalid', 'a section cannot move into itself');
    }
    const parent = locate(plan.items, parentId);
    if (!parent || parent.node.kind !== 'section') {
      throw new WyonError('not-found', `no section ${parentId}`);
    }
  }
  return insertNode(removeNode(plan, id), found.node, parentId, index);
}

function mapNode(items: readonly PlanNode[], id: string, change: (node: PlanNode) => PlanNode[]): PlanNode[] {
  return items.flatMap((node) => {
    if (node.id === id) return change(node);
    return node.kind === 'section' ? [{ ...node, children: mapNode(node.children, id, change) }] : [node];
  });
}

/** Replaces a section's own data (not its children). */
export function updateSection(plan: Plan, id: string, change: (section: PlanSection) => PlanSection): Plan {
  return { ...plan, items: mapNode(plan.items, id, (n) => (n.kind === 'section' ? [change(n)] : [n])) };
}

/** Removes a section and puts its children in its place. */
export function liftChildren(plan: Plan, id: string): Plan {
  return { ...plan, items: mapNode(plan.items, id, (n) => (n.kind === 'section' ? [...n.children] : [n])) };
}
