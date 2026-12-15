/** A note definition stored at the end of a text file: `[^id]: {flags} content`. */
export interface Note {
  readonly id: string;
  /** Flags such as `author`, `review`, `done`. No flag means a footnote. */
  readonly flags: readonly string[];
  readonly text: string;
}

export interface ParsedFile {
  /** Raw YAML between the `---` fences, without the fences, or null when absent. */
  readonly frontMatter: string | null;
  /** Markdown body without the trailing note definitions. */
  readonly body: string;
  readonly notes: readonly Note[];
}

const DEFINITION = /^\[\^([\w-]+)\]:[ \t]*(?:\{([^}\n]*)\}[ \t]*)?(.*)$/;

/** Splits a file into front matter, body and trailing note definitions. Never throws. */
export function parseFile(source: string): ParsedFile {
  let rest = source.replace(/\r\n/g, '\n');
  let frontMatter: string | null = null;

  const fm = /^---\n([\s\S]*?)\n---[ \t]*(?:\n|$)/.exec(rest);
  if (fm) {
    frontMatter = fm[1];
    rest = rest.slice(fm[0].length).replace(/^\n+/, '');
  }

  const lines = rest.split('\n');
  const notes: Note[] = [];
  let end = lines.length;
  while (end > 0) {
    const line = lines[end - 1];
    if (line.trim() === '') {
      end--;
      continue;
    }
    const m = DEFINITION.exec(line);
    if (!m) {
      break;
    }
    notes.unshift({ id: m[1], flags: (m[2] ?? '').split(/[\s,]+/).filter(Boolean), text: m[3] });
    end--;
  }

  return { frontMatter, body: lines.slice(0, end).join('\n').replace(/\n+$/, ''), notes };
}

function renderNote(note: Note): string {
  const flags = note.flags.length > 0 ? `{${note.flags.join(' ')}} ` : '';
  return `[^${note.id}]: ${flags}${note.text}`;
}

/** Reference ids in order of first appearance in a Markdown body. */
export function referenceOrder(body: string): string[] {
  const seen: string[] = [];
  for (const m of body.matchAll(/\[\^([\w-]+)\](?!:)/g)) {
    if (!seen.includes(m[1])) {
      seen.push(m[1]);
    }
  }
  return seen;
}

/**
 * Rebuilds a file. Definitions follow the order of the references in the body;
 * orphan definitions are kept at the end so nothing is lost (tolerant reading).
 */
export function joinFile(parsed: ParsedFile): string {
  const order = referenceOrder(parsed.body);
  const byId = new Map(parsed.notes.map((n) => [n.id, n]));
  const ordered: Note[] = [];
  for (const id of order) {
    const n = byId.get(id);
    if (n) {
      ordered.push(n);
      byId.delete(id);
    }
  }
  ordered.push(...byId.values());

  let out = '';
  if (parsed.frontMatter !== null) {
    out += `---\n${parsed.frontMatter}\n---\n\n`;
  }
  out += parsed.body;
  if (ordered.length > 0) {
    out += `\n\n${ordered.map(renderNote).join('\n')}`;
  }
  return `${out}\n`;
}
