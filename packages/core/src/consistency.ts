import { parsePartialDate } from './dates';
import type { ReadIssue } from './entity';
import { FORMAT_VERSION } from './meta';
import { checkLinks, type LinkIssue, type LinkedSheet } from './links';
import { flattenPlan } from './plan';
import { META_FILE, PLAN_FILE, type Loaded, type LoadedProject, type UnreadableFile } from './loader';
import { SHEET_TYPES, fieldDefs, isSheetType, referencedIds, fieldValueProblem } from './sheet-types';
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
  /** In English, with identifiers; `code` and `params` (titles) let the interface say it in its own language. */
  readonly message: string;
  readonly code?: string;
  readonly params?: Readonly<Record<string, string | number>>;
  readonly path?: string;
  /** Entity (sheet, text, section) the problem is shown on. */
  readonly entityId?: string;
  readonly field?: string;
  /** Other entities involved (link target, other side of an order conflict). */
  readonly related?: readonly string[];
  /** True when it needs no decision from the author, so it can be part of a repair of several problems at once. */
  readonly repairable: boolean;
  /** How it can be fixed: at once, after a confirmation, or once the author picked one of `choices`. */
  readonly fix?: FixMode;
  readonly choices?: readonly FixChoice[];
  /** Set for a header value the readers could not use. */
  readonly fromReader?: boolean;
}

export type FixMode = 'auto' | 'confirm' | 'choice';

export interface FixChoice {
  /** What {@link ProjectService.fixProblem} takes. */
  readonly value: string;
  /** Names to build the label of the choice with. */
  readonly params?: Readonly<Record<string, string>>;
}

/** Tells problems apart, to find one again in a later report. */
export function problemKey(p: Problem): string {
  return JSON.stringify([p.kind, p.path, p.entityId, p.field, p.related, p.message]);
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

function problem(p: Omit<Problem, 'repairable'>): Problem {
  // Lowering a newer format is never done along with the rest: it has to be chosen on its own.
  return { ...p, repairable: p.fix === 'auto' || (p.fix === 'confirm' && p.kind !== 'format-newer') };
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
        ...(file.reason === 'no id' ? { fix: 'auto' as const } : file.reason === 'no readable front matter' ? { fix: 'confirm' as const } : {}),
        code: 'unreadable-file',
        params: { path: file.path, reason: file.reason },
        message: `${file.path} cannot be used (${file.reason}); it has to be fixed by hand`,
      }),
    );
  }

  if (project.meta.format > FORMAT_VERSION) {
    problems.push(problem({ kind: 'format-newer', severity: 'warning', fix: 'confirm', path: META_FILE, code: 'format-newer', params: { format: project.meta.format, supported: FORMAT_VERSION }, message: `the project uses format ${project.meta.format}, newer than ${FORMAT_VERSION}` }));
  }
  const readIssues = (path: string, entityId: string | undefined, issues: readonly ReadIssue[]): void => {
    for (const issue of issues) {
      problems.push(
        problem({ kind: 'invalid-value', severity: 'warning', fix: 'confirm', fromReader: true, path, ...(entityId === undefined ? {} : { entityId }), field: issue.field, code: 'invalid-value', params: { field: issue.field, reason: issue.reason }, message: `${issue.field}: ${issue.reason}` }),
      );
    }
  };
  readIssues(META_FILE, undefined, project.meta.readIssues);
  readIssues(PLAN_FILE, undefined, project.plan.readIssues);

  /** The title of an element, to name it in `params`; its identifier when it has none or does not exist. */
  const titles = new Map<string, string>();
  for (const { node } of flattenPlan(project.plan.items)) {
    if (node.kind === 'section') titles.set(node.id, node.title);
  }
  for (const { value } of [...project.texts, ...project.sheets]) titles.set(value.id, value.title);
  const name = (id: string): string => titles.get(id) || id;

  // Identifiers must be unique across sheets, texts and sections.
  const owners = new Map<string, { where: string; title: string }[]>();
  const claim = (id: string, where: string, title = ''): void => {
    owners.set(id, [...(owners.get(id) ?? []), { where, title }]);
  };
  for (const { path, value } of project.sheets) claim(value.id, path, value.title);
  for (const { path, value } of project.texts) claim(value.id, path, value.title);
  for (const { node } of flattenPlan(project.plan.items)) {
    if (node.kind === 'section') claim(node.id, `${PLAN_FILE} (section)`, node.title);
  }
  for (const { path, value } of [...project.notes, ...project.trash]) claim(value.id, path);
  for (const [id, claims] of owners) {
    if (claims.length > 1) {
      const where = claims.map((c) => c.where);
      // Notes have no title, and two copies of an element often share theirs: the file then tells them apart.
      const names = claims.map(({ where: file, title }) => {
        if (title === '') return file;
        return claims.filter((c) => c.title === title).length > 1 ? `${title} (${file})` : title;
      });
      problems.push(problem({ kind: 'duplicate-id', severity: 'error', fix: 'choice', choices: claims.map((c, i) => ({ value: String(i), params: { name: c.title || c.where, path: c.where } })), entityId: id, path: where[1], code: 'duplicate-id', params: { names: names.join(', ') }, message: `identifier ${id} is used by ${where.join(', ')}` }));
    }
  }

  const sheetIds = new Set(project.sheets.map((s) => s.value.id));
  const textIds = new Set(project.texts.map((t) => t.value.id));
  const firstSheets = firstById(project.sheets);
  const firstTexts = firstById(project.texts);

  const unknownRef = (path: string, entityId: string, field: string, target: string, what: 'sheet' | 'text' | 'entity'): void => {
    problems.push(problem({ kind: 'broken-reference', severity: 'warning', fix: 'confirm', path, entityId, field, related: [target], code: `broken-reference-${what}`, params: { field, target: name(target) }, message: `${field}: ${what} ${target} does not exist` }));
  };

  // Sheets: type, unknown fields, value formats, references.
  for (const { path, value: sheet } of firstSheets) {
    readIssues(path, sheet.id, sheet.readIssues);
    if (sheet.type !== '' && !isSheetType(sheet.type)) {
      problems.push(problem({ kind: 'unknown-type', severity: 'warning', fix: 'choice', choices: SHEET_TYPES.map((value) => ({ value })), path, entityId: sheet.id, field: 'type', code: 'unknown-type', params: { type: sheet.type }, message: `unknown sheet type "${sheet.type}"` }));
    } else if (isSheetType(sheet.type)) {
      for (const key of Object.keys(sheet.extra)) {
        problems.push(problem({ kind: 'unknown-field', severity: 'warning', fix: 'confirm', path, entityId: sheet.id, field: key, code: 'unknown-field-sheet', params: { field: key, type: sheet.type }, message: `${key}: not a field of a ${sheet.type} sheet (kept as is)` }));
      }
      for (const def of fieldDefs(sheet.type)) {
        const value = sheet.fields[def.name];
        if (value === undefined) continue;
        const reason = fieldValueProblem(def, value);
        if (reason) {
          problems.push(problem({ kind: 'invalid-value', severity: 'warning', fix: 'confirm', path, entityId: sheet.id, field: def.name, code: 'invalid-value', params: { field: def.name, reason }, message: `${def.name}: ${reason}` }));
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
      problems.push(problem({ kind: 'unknown-field', severity: 'warning', fix: 'confirm', path, entityId: text.id, field: key, code: 'unknown-field-text', params: { field: key }, message: `${key}: not a field of a text (kept as is)` }));
    }
    if (text.date !== undefined && parsePartialDate(text.date) === null) {
      problems.push(problem({ kind: 'invalid-value', severity: 'warning', fix: 'confirm', path, entityId: text.id, field: 'date', code: 'invalid-value', params: { field: 'date', reason: 'expected YYYY, YYYY-MM or YYYY-MM-DD' }, message: 'date: expected YYYY, YYYY-MM or YYYY-MM-DD' }));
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
      problems.push(problem({ ...common, kind: 'broken-link', fix: 'confirm', code: 'broken-link', params: { to: name(issue.to) }, message: `link to ${issue.to}, which does not exist` }));
    } else if (issue.kind === 'missing-reverse') {
      problems.push(problem({ ...common, kind: 'missing-reverse', fix: 'auto', code: 'missing-reverse', params: { to: name(issue.to), from: name(issue.from) }, message: `${issue.to} does not link back to ${issue.from}` }));
    } else if (issue.kind === 'self-link') {
      problems.push(problem({ ...common, kind: 'self-link', fix: 'auto', code: 'self-link', message: 'a sheet linked to itself' }));
    } else {
      problems.push(problem({ ...common, kind: 'duplicate-link', fix: 'auto', code: 'duplicate-link', params: { to: name(issue.to) }, message: `link to ${issue.to} declared twice` }));
    }
  }

  // The plan (T11).
  const seenNodes = new Set<string>();
  for (const { node } of flattenPlan(project.plan.items)) {
    if (seenNodes.has(node.id)) {
      problems.push(problem({ kind: 'plan-duplicate-node', severity: 'warning', ...(node.kind === 'text' ? { fix: 'auto' as const } : {}), path: PLAN_FILE, entityId: node.id, code: 'plan-duplicate-node', params: { id: name(node.id) }, message: `${node.id} appears twice in the plan` }));
    }
    seenNodes.add(node.id);
    if (node.kind === 'text' && !textIds.has(node.id)) {
      problems.push(problem({ kind: 'plan-unknown-text', severity: 'warning', fix: 'confirm', path: PLAN_FILE, entityId: node.id, code: 'plan-unknown-text', params: { id: name(node.id) }, message: `the plan lists text ${node.id}, which does not exist` }));
    }
  }

  // Chronological order (T17, T19): texts and events, relations written on both sides.
  const entries = buildTimelineEntries(project);
  const pathById = new Map<string, string>([...firstTexts.map((t) => [t.value.id, t.path] as const), ...pathOf]);
  /** One choice per declared relation between the elements in conflict: removing it breaks the contradiction. */
  const orderFix = (ids: readonly string[]): { fix?: FixMode; choices?: FixChoice[] } => {
    const choices: FixChoice[] = [];
    const seen = new Set<string>();
    for (const entry of entries.filter((e) => ids.includes(e.id))) {
      for (const [kind, others] of [['after', entry.after], ['before', entry.before], ['same-time', entry.sameTime]] as const) {
        for (const id of others ?? []) {
          const pair = [entry.id, id].sort().join('|');
          if (!ids.includes(id) || id === entry.id || seen.has(pair)) continue;
          seen.add(pair);
          const [first, second] = kind === 'after' ? [id, entry.id] : [entry.id, id];
          choices.push({ value: pair, params: { first: name(first), second: name(second), relation: kind === 'same-time' ? 'same' : 'before' } });
        }
      }
    }
    return choices.length === 0 ? {} : { fix: 'choice', choices };
  };
  for (const issue of layoutTimeline(entries).issues) {
    const [id, ...others] = issue.ids;
    const common = { severity: 'warning' as const, path: pathById.get(id), entityId: id, related: others };
    switch (issue.kind) {
      case 'missing-reverse':
        problems.push(problem({ ...common, kind: 'order-missing-reverse', fix: 'auto', code: 'order-missing-reverse', params: { other: name(others[0]!), id: name(id) }, message: `${others[0]} does not declare the matching order relation with ${id}` }));
        break;
      case 'unknown-reference':
        problems.push(problem({ ...common, kind: 'broken-reference', fix: 'confirm', field: 'order', code: 'order-broken-reference', params: { other: name(others[0]!) }, message: `order relation to ${others[0]}, which does not exist` }));
        break;
      case 'self-reference':
        problems.push(problem({ ...common, kind: 'order-self-reference', fix: 'auto', code: 'order-self-reference', message: 'an element ordered relative to itself' }));
        break;
      case 'date-contradiction':
        problems.push(problem({ ...common, kind: 'order-conflict', ...orderFix(issue.ids), code: 'order-dates', params: { ids: issue.ids.map(name).join(', ') }, message: `the order of ${issue.ids.join(' and ')} contradicts their dates` }));
        break;
      case 'cycle':
        problems.push(problem({ ...common, kind: 'order-conflict', ...orderFix(issue.ids), code: 'order-cycle', params: { ids: issue.ids.map(name).join(', ') }, message: `contradictory order between ${issue.ids.join(', ')}` }));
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
    problems: problems.map((p) => withSubject(p, titles)),
  };
}

/** Codes whose sentence already names the elements concerned. */
const NAMING_CODES: ReadonlySet<string> = new Set(['duplicate-id', 'missing-reverse', 'order-missing-reverse', 'order-dates', 'order-cycle', 'plan-duplicate-node', 'plan-unknown-text']);

/** Adds `subject`, the title of the sheet or text a problem is about, when its sentence does not say it. */
function withSubject(p: Problem, titles: ReadonlyMap<string, string>): Problem {
  const subject = p.entityId === undefined || NAMING_CODES.has(p.code ?? '') ? undefined : titles.get(p.entityId);
  return subject ? { ...p, params: { ...p.params, subject } } : p;
}
