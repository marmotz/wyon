/** The limited Markdown of a changelog text: paragraphs, lists, bold and inline code. A link shows its label only. */
export interface Segment {
  readonly text: string;
  readonly bold: boolean;
  readonly code: boolean;
}

export type Block = { readonly kind: 'p'; readonly segments: Segment[] } | { readonly kind: 'ul' | 'ol'; readonly items: Segment[][] };

const ITEM = /^\s*(?:([-*+])|\d+[.)])\s+(.*)$/;

export function parseInline(text: string): Segment[] {
  const segments: Segment[] = [];
  const plain = text.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1');
  let bold = false;
  for (const part of plain.split(/(`[^`]+`|\*\*)/)) {
    if (part === '**') {
      bold = !bold;
    } else if (part !== '') {
      const code = part.length > 2 && part.startsWith('`') && part.endsWith('`');
      segments.push({ text: code ? part.slice(1, -1) : part, bold, code });
    }
  }
  return segments;
}

export function parseMarkdown(source: string): Block[] {
  const raw: { kind: Block['kind']; lines: string[] }[] = [];
  let open = false;
  for (const line of source.split('\n')) {
    if (line.trim() === '') {
      open = false;
      continue;
    }
    const item = ITEM.exec(line);
    const last = raw.at(-1);
    if (item) {
      const kind = item[1] ? 'ul' : 'ol';
      if (last?.kind === kind) last.lines.push(item[2]!);
      else raw.push({ kind, lines: [item[2]!] });
    } else if (open && last) {
      // A wrapped line continues the paragraph or the list item.
      last.lines.push(`${last.lines.pop()} ${line.trim()}`);
    } else {
      raw.push({ kind: 'p', lines: [line.trim()] });
    }
    open = true;
  }
  return raw.map(({ kind, lines }): Block => (kind === 'p' ? { kind, segments: parseInline(lines.join(' ')) } : { kind, items: lines.map(parseInline) }));
}
