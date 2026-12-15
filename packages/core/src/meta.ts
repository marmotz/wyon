import { parse } from 'yaml';
import { dumpYaml } from './front-matter';
import { withExtra, type ReadIssue } from './entity';

/** Version of the file format this code writes. A project from the future is still opened (D23). */
export const FORMAT_VERSION = 1;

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
  readonly extra: Readonly<Record<string, unknown>>;
  readonly readIssues: readonly ReadIssue[];
}

export const DEFAULT_LANGUAGE = 'fr';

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
  const { format, title, language, footnotes, typographyProfile, ...extra } = data as Record<string, unknown>;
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
  const foot = text('footnotes', footnotes);
  return {
    format: typeof format === 'number' ? format : FORMAT_VERSION,
    title: text('title', title) ?? '',
    language: text('language', language) ?? DEFAULT_LANGUAGE,
    ...(foot === undefined ? {} : { footnotes: foot }),
    ...(profile === undefined ? {} : { typographyProfile: profile }),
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
      },
      meta.extra,
    ),
  );
}
