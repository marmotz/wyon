import { parse, stringify } from 'yaml';
import { deepEqual, mergeData, type DataConflict } from './merge-data';
import { mergeText, type TextConflict } from './merge-text';

export type Conflict = TextConflict | DataConflict;

export interface FileMerge {
  readonly content: string;
  readonly conflicts: readonly Conflict[];
}

const FRONT = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;

function readYaml(text: string): { ok: true; value: unknown } | { ok: false } {
  try {
    return { ok: true, value: parse(text) ?? {} };
  } catch {
    return { ok: false };
  }
}

/** Keeps the original text of a side when the merge changed nothing for it, so files are not reformatted. */
function yamlText(value: unknown, mineText: string, mineValue: unknown, theirsText: string, theirsValue: unknown): string {
  if (deepEqual(value, mineValue)) return mineText;
  if (deepEqual(value, theirsValue)) return theirsText;
  return stringify(value, { lineWidth: 0 }).replace(/\n$/, '');
}

function mergeYamlFile(base: string, mine: string, theirs: string): FileMerge | null {
  const b = readYaml(base);
  const m = readYaml(mine);
  const t = readYaml(theirs);
  if (!b.ok || !m.ok || !t.ok) return null;
  const { value, conflicts } = mergeData(b.value, m.value, t.value);
  return { content: yamlText(value, mine, m.value, theirs, t.value) + (mine.endsWith('\n') ? '\n' : ''), conflicts };
}

function mergeSheet(base: string, mine: string, theirs: string): FileMerge | null {
  const [b, m, t] = [FRONT.exec(base), FRONT.exec(mine), FRONT.exec(theirs)];
  if (!b || !m || !t) return null;
  const [bd, md, td] = [readYaml(b[1]), readYaml(m[1]), readYaml(t[1])];
  if (!bd.ok || !md.ok || !td.ok) return null;
  const data = mergeData(bd.value, md.value, td.value);
  const body = mergeText(base.slice(b[0].length), mine.slice(m[0].length), theirs.slice(t[0].length));
  const head = yamlText(data.value, m[1], md.value, t[1], td.value);
  return { content: `---\n${head}\n---\n${body.text}`, conflicts: [...data.conflicts, ...body.conflicts] };
}

/**
 * Three-way merge of one project file, by kind: sheets and texts (front matter by key, body by paragraph then
 * word), YAML files by key, anything else as text. Falls back to a text merge when a file cannot be parsed
 * (tolerant reading, T12).
 */
export function mergeFile(path: string, base: string, mine: string, theirs: string): FileMerge {
  if (mine === theirs) return { content: mine, conflicts: [] };
  if (base === mine) return { content: theirs, conflicts: [] };
  if (base === theirs) return { content: mine, conflicts: [] };
  const structured = path.endsWith('.md') ? mergeSheet(base, mine, theirs) : path.endsWith('.yaml') ? mergeYamlFile(base, mine, theirs) : null;
  if (structured) return structured;
  const text = mergeText(base, mine, theirs);
  return { content: text.text, conflicts: text.conflicts };
}
