import type { NotesPlacement, SectionNode, TextNode } from './model.js';

/** Format-neutral flow of an export: headings, paragraphs and note lists, footnotes numbered across the whole book. */
export type Inline = { readonly kind: 'text'; readonly text: string } | { readonly kind: 'note'; readonly n: number };

export type Block =
  | { readonly kind: 'heading'; readonly level: number; readonly title: string; readonly id: string }
  | { readonly kind: 'paragraph'; readonly inlines: readonly Inline[] }
  | { readonly kind: 'notes'; readonly entries: readonly { readonly n: number; readonly text: string }[] };

/** One chapter per top-level node of the book. */
export function buildChapters(root: readonly (SectionNode | TextNode)[], placement: NotesPlacement = 'footnote'): Block[][] {
  let counter = 0;
  let headings = 0;
  let pending: { n: number; text: string }[] = [];
  const chapters: Block[][] = [];

  const flush = (out: Block[]): void => {
    if (pending.length > 0) {
      out.push({ kind: 'notes', entries: pending });
      pending = [];
    }
  };

  const walk = (nodes: readonly (SectionNode | TextNode)[], depth: number, out: Block[]): void => {
    for (const node of nodes) {
      headings += 1;
      out.push({ kind: 'heading', level: Math.min(depth + 1, 6), title: node.title, id: `h${headings}` });
      if (node.kind === 'section') {
        walk(node.children, depth + 1, out);
        continue;
      }
      for (const paragraph of node.paragraphs) {
        const inlines: Inline[] = [];
        for (const segment of paragraph) {
          if (typeof segment === 'string') {
            inlines.push({ kind: 'text', text: segment });
          } else {
            counter += 1;
            pending.push({ n: counter, text: segment.note });
            inlines.push({ kind: 'note', n: counter });
          }
        }
        out.push({ kind: 'paragraph', inlines });
      }
      if (placement === 'footnote') {
        flush(out);
      }
    }
  };

  for (const node of root) {
    const out: Block[] = [];
    walk([node], 0, out);
    if (placement === 'chapter-end') {
      flush(out);
    }
    chapters.push(out);
  }
  if (placement === 'book-end' && chapters.length > 0) {
    flush(chapters[chapters.length - 1]);
  }
  return chapters;
}
