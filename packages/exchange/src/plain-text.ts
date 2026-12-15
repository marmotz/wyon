import { buildChapters } from './layout.js';
import type { TextExportOptions } from './markdown.js';
import type { SectionNode, TextNode } from './model.js';

/** Plain text: titles underlined for the first two levels, footnotes as `[n]` with the notes listed after. */
export function exportPlainText(root: readonly (SectionNode | TextNode)[], options: TextExportOptions = {}): string {
  const parts: string[] = [];
  for (const block of buildChapters(root, options.notes).flat()) {
    if (block.kind === 'heading') {
      const underline = block.level === 1 ? '=' : block.level === 2 ? '-' : '';
      parts.push(underline ? `${block.title}\n${underline.repeat(Math.max(block.title.length, 1))}` : block.title);
    } else if (block.kind === 'paragraph') {
      parts.push(block.inlines.map((i) => (i.kind === 'text' ? i.text : `[${i.n}]`)).join(''));
    } else {
      parts.push(block.entries.map((e) => `[${e.n}] ${e.text}`).join('\n'));
    }
  }
  return parts.length === 0 ? '' : `${parts.join('\n\n')}\n`;
}
