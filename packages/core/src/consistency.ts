import { parsePartialDate } from './dates';
import type { ReadIssue } from './entity';
import { FORMAT_VERSION } from './meta';
import { checkLinks, type LinkIssue, type LinkedSheet } from './links';
import { flattenPlan } from './plan';
import { META_FILE, PLAN_FILE, type Loaded, type LoadedProject, type UnreadableFile } from './loader';
import { fieldDefs, isSheetType, referencedIds, fieldValueProblem } from './sheet-types';
import { layoutTimeline, type TimelineEntry } from './timeline';

export type ProblemKind =
  | 'unreadable-file'
  | 'duplicate-id'
  | 'format-newer'
  | 'unknown-type'
  | 'unknown-field'
  | 'invalid-value'
  | 'broken-link'
  | 'broken-reference'
  | 'missing-reverse'
  | 'self-link'
  | 'duplicate-link'
  | 'order-conflict'
  | 'order-missing-reverse'
  | 'order-self-reference'
  | 'plan-unknown-text'
  | 'plan-duplicate-node';

export interface Problem {
  readonly kind: ProblemKind;
  /** Nothing is ever blocking (D9, D55): `error` means a file cannot be used at all, `warning` the rest. */
  readonly severity: 'error' | 'warning';
  readonly message: string;
  readonly path?: string;
  /** Entity (sheet, text, section) the problem is shown on. */
  readonly entityId?: string;
  readonly field?: string;
  /** Other entities involved (link target, other side of an order conflict). */
  readonly related?: readonly string[];
  /** True when {@link ProjectService.repair} can fix it without deleting anything. */
  readonly repairable: boolean;
}

/** Superset of the first prototype's report: `sheets`, `issues` and `unreadable` keep their meaning. */
export interface ConsistencyReport {
  readonly sheets: number;
  readonly texts: number;
  readonly notes: number;
  /** The link problems (T16) in their raw form. */
  readonly issues: readonly LinkIssue[];
  readonly unreadable: readonly UnreadableFile[];
  /** Every problem, link problems included. Empty when the project is consistent. */
  readonly problems: readonly Problem[];
}

/** Texts and event sheets as timeline entries (first occurrence of each id wins). */
export function buildTimelineEntries(project: LoadedProject): TimelineEntry[] {
  const entries = new Map<string, TimelineEntry>();
  for (const { value: t } of project.texts) {
    if (entries.has(t.id)) continue;
    entries.set(t.id, { id: t.id, title: t.title, ...(t.date === undefined ? {} : { date: t.date }), after: t.after, before: t.before, sameTime: t.sameTime });
  }
  for (const { value: s } of project.sheets) {
    if (s.type !== 'event' || entries.has(s.id)) continue;
    const list = (name: string): string[] => {
      const v = s.fields[name];
      return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
    };
    const date = s.fields['date'];
    entries.set(s.id, {
      id: s.id,
      title: s.title,
      ...(typeof date === 'string' && parsePartialDate(date) !== null ? { date } : {}),
      after: list('after'),
      before: list('before'),
      sameTime: list('same-time'),
    });
  }
  return [...entries.values()];
}

function firstById<T extends { readonly id: string }>(list: readonly Loaded<T>[]): Loaded<T>[] {
  const seen = new Set<string>();
  return list.filter((item) => !seen.has(item.value.id) && !!seen.add(item.value.id));
}

function problem(p: Omit<Problem, 'repairable'> & { repairable?: boolean }): Problem {
  return { repairable: false, ...p };
}

/** Pure: reads nothing, changes nothing. Never throws. */
export function checkLoaded(project: LoadedProject): ConsistencyReport {
  const problems: Problem[] = [];

  for (const file of project.unreadable) {
    problems.push(
      problem({
        kind: 'unreadable-file',
        severity: 'error',
        path: file.path,
        message: `${file.path} cannot be used (${file.reason}); it has to be fixed by hand`,
      }),
    );
  }

  if (project.meta.format > FORMAT_VERSION) {
    problems.push(problem({ kind: 'format-newer', severity: 'warning', path: META_FILE, message: `the project uses format ${project.meta.format}, newer than ${FORMAT_VERSION}` }));
  }
  const readIssues = (path: string, entityId: string | undefined, issues: readonly ReadIssue[]): void => {
    for (const issue of issues) {
      problems.push(
        problem({ kind: 'invalid-value', severity: 'warning', path, ...(entityId === undefined ? {} : { entityId }), field: issue.field, message: `${issue.field}: ${issue.reason}` }),
      );
    }
  };
  readIssues(META_FILE, undefined, project.meta.readIssues);
  readIssues(PLAN_FILE, undefined, project.plan.readIssues);

  // Identifiers must be unique across sheets, texts and sections.
  const owners = new Map<string, string[]>();
  const claim = (id: string, where: string): void => {
    owners.set(id, [...(owners.get(id) ?? []), where]);
  };
  for (const { path, value } of project.sheets) claim(value.id, path);
  for (const { path, value } of project.texts) claim(value.id, path);
  for (const { node } of flattenPlan(project.plan.items)) {
    if (node.kind === 'section') claim(node.id, `${PLAN_FILE} (section)`);
  }
  for (const { path, value } of [...project.notes, ...project.trash]) claim(value.id, path);
  for (const [id, where] of owners) {
    if (where.length > 1) {
      problems.push(problem({ kind: 'duplicate-id', severity: 'error', entityId: id, path: where[1], message: `identifier ${id} is used by ${where.join(', ')}` }));
    }
  }

  const sheetIds = new Set(project.sheets.map((s) => s.value.id));
  const textIds = new Set(project.texts.map((t) => t.value.id));
  const firstSheets = firstById(project.sheets);
  const firstTexts = firstById(project.texts);

  const unknownRef = (path: string, entityId: string, field: string, target: string, what: string): void => {
    problems.push(problem({ kind: 'broken-reference', severity: 'warning', path, entityId, field, related: [target], message: `${field}: ${what} ${target} does not exist` }));
  };

  // Sheets: type, unknown fields, value formats, references.
  for (const { path, value: sheet } of firstSheets) {
    readIssues(path, sheet.id, sheet.readIssues);
    if (sheet.type !== '' && !isSheetType(sheet.type)) {
      problems.push(problem({ kind: 'unknown-type', severity: 'warning', path, entityId: sheet.id, field: 'type', message: `unknown sheet type "${sheet.type}"` }));
    } else if (isSheetType(sheet.type)) {
      for (const key of Object.keys(sheet.extra)) {
        problems.push(problem({ kind: 'unknown-field', severity: 'warning', path, entityId: sheet.id, field: key, message: `${key}: not a field of a ${sheet.type} sheet (kept as is)` }));
      }
      for (const def of fieldDefs(sheet.type)) {
        const value = sheet.fields[def.name];
        if (value === undefined) continue;
        const reason = fieldValueProblem(def, value);
        if (reason) {
          problems.push(problem({ kind: 'invalid-value', severity: 'warning', path, entityId: sheet.id, field: def.name, message: `${def.name}: ${reason}` }));
          continue;
        }
        const refs = referencedIds(def, value);
        for (const id of refs.sheets) if (!sheetIds.has(id)) unknownRef(path, sheet.id, def.name, id, 'sheet');
        for (const id of refs.texts) if (!textIds.has(id)) unknownRef(path, sheet.id, def.name, id, 'text');
        for (const id of refs.entities) if (!sheetIds.has(id) && !textIds.has(id)) unknownRef(path, sheet.id, def.name, id, 'entity');
      }
    }
    for (const appearance of sheet.appearances) {
      if (!textIds.has(appearance.text)) unknownRef(path, sheet.id, 'appearances', appearance.text, 'text');
    }
  }

  // Texts.
  for (const { path, value: text } of firstTexts) {
    readIssues(path, text.id, text.readIssues);
    for (const key of Object.keys(text.extra)) {
      problems.push(problem({ kind: 'unknown-field', severity: 'warning', path, entityId: text.id, field: key, message: `${key}: not a field of a text (kept as is)` }));
    }
    if (text.date !== undefined && parsePartialDate(text.date) === null) {
      problems.push(problem({ kind: 'invalid-value', severity: 'warning', path, entityId: text.id, field: 'date', message: 'date: expected YYYY, YYYY-MM or YYYY-MM-DD' }));
    }
    if (text.location !== undefined && !sheetIds.has(text.location)) unknownRef(path, text.id, 'location', text.location, 'sheet');
    for (const id of text.characters) if (!sheetIds.has(id)) unknownRef(path, text.id, 'characters', id, 'sheet');
  }

  // Links, written in both sheets (T16).
  const pathOf = new Map(firstSheets.map((s) => [s.value.id, s.path]));
  const linked: LinkedSheet[] = firstSheets.map((s) => ({ id: s.value.id, links: s.value.links }));
  const issues = checkLinks(linked);
  for (const issue of issues) {
    const common = { severity: 'warning' as const, path: pathOf.get(issue.from), entityId: issue.from, field: 'links', related: [issue.to] };
    if (issue.kind === 'unknown-target') {
      problems.push(problem({ ...common, kind: 'broken-link', message: `link to ${issue.to}, which does not exist` }));
    } else if (issue.kind === 'missing-reverse') {
      problems.push(problem({ ...common, kind: 'missing-reverse', repairable: true, message: `${issue.to} does not link back to ${issue.from}` }));
    } else if (issue.kind === 'self-link') {
      problems.push(problem({ ...common, kind: 'self-link', message: 'a sheet linked to itself' }));
    } else {
      problems.push(problem({ ...common, kind: 'duplicate-link', message: `link to ${issue.to} declared twice` }));
    }
  }

  // The plan (T11).
  const seenNodes = new Set<string>();
  for (const { node } of flattenPlan(project.plan.items)) {
    if (seenNodes.has(node.id)) {
      problems.push(problem({ kind: 'plan-duplicate-node', severity: 'warning', path: PLAN_FILE, entityId: node.id, message: `${node.id} appears twice in the plan` }));
    }
    seenNodes.add(node.id);
    if (node.kind === 'text' && !textIds.has(node.id)) {
      problems.push(problem({ kind: 'plan-unknown-text', severity: 'warning', path: PLAN_FILE, entityId: node.id, message: `the plan lists text ${node.id}, which does not exist` }));
    }
  }

  // Chronological order (T17, T19): texts and events, relations written on both sides.
  const entries = buildTimelineEntries(project);
  const pathById = new Map<string, string>([...firstTexts.map((t) => [t.value.id, t.path] as const), ...pathOf]);
  for (const issue of layoutTimeline(entries).issues) {
    const [id, ...others] = issue.ids;
    const common = { severity: 'warning' as const, path: pathById.get(id), entityId: id, related: others };
    switch (issue.kind) {
      case 'missing-reverse':
        problems.push(problem({ ...common, kind: 'order-missing-reverse', repairable: true, message: `${others[0]} does not declare the matching order relation with ${id}` }));
        break;
      case 'unknown-reference':
        problems.push(problem({ ...common, kind: 'broken-reference', field: 'order', message: `order relation to ${others[0]}, which does not exist` }));
        break;
      case 'self-reference':
        problems.push(problem({ ...common, kind: 'order-self-reference', message: 'an element ordered relative to itself' }));
        break;
      case 'date-contradiction':
        problems.push(problem({ ...common, kind: 'order-conflict', message: `the order of ${issue.ids.join(' and ')} contradicts their dates` }));
        break;
      case 'cycle':
        problems.push(problem({ ...common, kind: 'order-conflict', message: `contradictory order between ${issue.ids.join(', ')}` }));
        break;
      case 'invalid-date':
        break; // reported with the entity's own value check
    }
  }

  return {
    sheets: project.sheets.length,
    texts: project.texts.length,
    notes: project.notes.length,
    issues,
    unreadable: project.unreadable,
    problems,
  };
}
