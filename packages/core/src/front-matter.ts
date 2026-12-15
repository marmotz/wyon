import { parse, stringify } from 'yaml';

export interface FrontMatter {
  readonly data: Readonly<Record<string, unknown>>;
  readonly body: string;
}

/** Splits `---` YAML front matter from the body. Returns null when there is none or it is not a mapping. */
export function readFrontMatter(source: string): FrontMatter | null {
  const match = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(source);
  if (!match) {
    return null;
  }
  let data: unknown;
  try {
    data = parse(match[1]);
  } catch {
    return null;
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    return null;
  }
  return { data: data as Record<string, unknown>, body: source.slice(match[0].length) };
}

/** Keeps `body` as is, except line endings are `\n` and a non-empty body ends with exactly one `\n` (T40). */
export function normalizeBody(body: string): string {
  const text = body.replace(/\r\n?/g, '\n').replace(/\n+$/g, '');
  return text === '' ? '' : `${text}\n`;
}

/**
 * Writes `---` YAML front matter and the body. Deterministic (T40): the keys come out in the order
 * of `data`, long strings are never folded, undefined values are skipped, output depends only on the input.
 */
export function writeFrontMatter(data: Readonly<Record<string, unknown>>, body: string): string {
  return `---\n${dumpYaml(data)}---\n${body}`;
}

/** Deterministic YAML dump of a mapping (no folding, no `undefined`, always ends with a newline). */
export function dumpYaml(data: Readonly<Record<string, unknown>>): string {
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data)) {
    if (value !== undefined) {
      clean[key] = value;
    }
  }
  return Object.keys(clean).length === 0 ? '' : stringify(clean, { lineWidth: 0 });
}
