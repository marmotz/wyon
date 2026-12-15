import { buildChapters, type Block, type Inline } from './layout.js';
import type { NotesPlacement, SectionNode, TextNode } from './model.js';

export interface TextExportOptions {
  /** Defaults to `footnote` (notes right after the text that carries them). */
  readonly notes?: NotesPlacement;
}

const escapeMarkdown = (text: string): string => text.replace(/([\\`*_[\]<>])/g, '\\$1').replace(/^(\s*)([#>+-]|\d+\.)(\s)/g, '$1\\$2$3');

function inline(i: Inline, markNote: (n: number) => string): string {
  return i.kind === 'text' ? escapeMarkdown(i.text) : markNote(i.n);
}

function render(blocks: readonly Block[], markNote: (n: number) => string, noteLine: (n: number, text: string) => string, heading: (b: Extract<Block, { kind: 'heading' }>) => string): string[] {
  const parts: string[] = [];
  for (const block of blocks) {
    if (block.kind === 'heading') {
      parts.push(heading(block));
    } else if (block.kind === 'paragraph') {
      parts.push(block.inlines.map((i) => inline(i, markNote)).join(''));
    } else {
      parts.push(block.entries.map((e) => noteLine(e.n, e.text)).join('\n'));
    }
  }
  return parts;
}

/** Markdown with real headings and `[^n]` footnotes. Author notes are never part of the model, so never written. */
export function exportMarkdown(root: readonly (SectionNode | TextNode)[], options: TextExportOptions = {}): string {
  const blocks = buildChapters(root, options.notes).flat();
  const parts = render(
    blocks,
    (n) => `[^${n}]`,
    (n, text) => `[^${n}]: ${escapeMarkdown(text)}`,
    (b) => `${'#'.repeat(b.level)} ${escapeMarkdown(b.title)}`,
  );
  return parts.length === 0 ? '' : `${parts.join('\n\n')}\n`;
}
