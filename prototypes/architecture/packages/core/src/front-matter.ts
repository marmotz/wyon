import { parse } from 'yaml';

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
