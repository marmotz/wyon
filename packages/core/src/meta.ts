import { parse } from 'yaml';
import { dumpYaml } from './front-matter';
import { withExtra, type ReadIssue } from './entity';
import { autoColor } from './status-colors';

/** Version of the file format this code writes. A project from the future is still opened (D23). */
export const FORMAT_VERSION = 2;

/** A progress status of the project (D84). Without `name`, the interface translates the id. */
export interface ProjectStatus {
  readonly id: string;
  readonly name?: string;
  /** Id of a hue of {@link STATUS_COLORS}, never a hexadecimal value. */
  readonly color: string;
}

/** Statuses of a project that does not list any. */
export const DEFAULT_PROJECT_STATUSES: readonly ProjectStatus[] = [
  { id: 'todo', color: 'orange' },
  { id: 'done', color: 'green' },
];

/** wyon.yaml: the marker of a project (T9). */
export interface ProjectMeta {
  readonly format: number;
  readonly title: string;
  /** Language of the work (D-localisation): `fr`, `en-GB`, `en-US`. */
  readonly language: string;
  /** Where footnotes go ("page" by default). */
  readonly footnotes?: string;
  /** Copy of the typography profile used (T32), opaque to this layer. */
  readonly typographyProfile?: Readonly<Record<string, unknown>>;
  /** Ordered progress statuses. Absent: {@link DEFAULT_PROJECT_STATUSES}, see {@link projectStatuses}. */
  readonly statuses?: readonly ProjectStatus[];
  readonly extra: Readonly<Record<string, unknown>>;
  readonly readIssues: readonly ReadIssue[];
}

export const DEFAULT_LANGUAGE = 'fr';

/** The statuses of a project, the defaults when it lists none. */
export function projectStatuses(meta: ProjectMeta): readonly ProjectStatus[] {
  return meta.statuses ?? DEFAULT_PROJECT_STATUSES;
}

function parseStatuses(value: unknown, issues: ReadIssue[], extra: Record<string, unknown>): readonly ProjectStatus[] | undefined {
  if (value === undefined || value === null) return undefined;
  if (!Array.isArray(value)) {
    issues.push({ field: 'statuses', reason: 'expected a list' });
    extra['statuses'] = value;
    return undefined;
  }
  const list: ProjectStatus[] = [];
  value.forEach((entry, index) => {
    const field = `statuses[${index}]`;
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
      issues.push({ field, reason: 'expected a mapping' });
      return;
    }
    const { id, name, color } = entry as Record<string, unknown>;
    if (typeof id !== 'string' || id.trim() === '') {
      issues.push({ field, reason: 'expected an id' });
      return;
    }
    if (list.some((s) => s.id === id)) {
      issues.push({ field, reason: `duplicate id ${id}` });
      return;
    }
    let hue: string;
    if (typeof color === 'string' && color !== '') {
      hue = color;
    } else {
      issues.push({ field, reason: 'expected a colour' });
      hue = autoColor(list.map((s) => s.color));
    }
    list.push({ id, ...(typeof name === 'string' && name !== '' ? { name } : {}), color: hue });
  });
  return list;
}

export function parseMeta(source: string): ProjectMeta | null {
  let data: unknown;
  try {
    data = parse(source);
  } catch {
    return null;
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    return null;
  }
  const { format, title, language, footnotes, typographyProfile, statuses, ...extra } = data as Record<string, unknown>;
  const issues: ReadIssue[] = [];
  const text = (key: string, value: unknown): string | undefined => {
    if (value === undefined || value === null) return undefined;
    if (typeof value === 'string') return value;
    issues.push({ field: key, reason: 'expected text' });
    extra[key] = value;
    return undefined;
  };
  let profile: Record<string, unknown> | undefined;
  if (typeof typographyProfile === 'object' && typographyProfile !== null && !Array.isArray(typographyProfile)) {
    profile = typographyProfile as Record<string, unknown>;
  } else if (typographyProfile !== undefined && typographyProfile !== null) {
    issues.push({ field: 'typographyProfile', reason: 'expected a mapping' });
    extra['typographyProfile'] = typographyProfile;
  }
  const list = parseStatuses(statuses, issues, extra);
  const foot = text('footnotes', footnotes);
  return {
    format: typeof format === 'number' ? format : FORMAT_VERSION,
    title: text('title', title) ?? '',
    language: text('language', language) ?? DEFAULT_LANGUAGE,
    ...(foot === undefined ? {} : { footnotes: foot }),
    ...(profile === undefined ? {} : { typographyProfile: profile }),
    ...(list === undefined ? {} : { statuses: list }),
    extra,
    readIssues: issues,
  };
}

export function serializeMeta(meta: ProjectMeta): string {
  return dumpYaml(
    withExtra(
      {
        format: meta.format,
        title: meta.title,
        language: meta.language,
        footnotes: meta.footnotes,
        typographyProfile: meta.typographyProfile,
        statuses: meta.statuses?.map((s) => ({ id: s.id, ...(s.name === undefined ? {} : { name: s.name }), color: s.color })),
      },
      meta.extra,
    ),
  );
}
