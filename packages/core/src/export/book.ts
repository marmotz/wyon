import type { Paragraph, Segment, SectionNode, TextNode } from '@wyon/exchange';
import { isFootnote, splitBody, tokenize } from '../body';
import type { Loaded } from '../loader';
import type { PlanNode } from '../plan';
import type { WyonText } from '../text';

/** Prose of a text in the exchange model: one paragraph per line, footnotes inline, author notes apart. */
export function textToNode(text: WyonText): TextNode {
  const { paragraphs, notes } = splitBody(text.body);
  const result: Paragraph[] = [];
  for (const line of paragraphs) {
    const segments: Segment[] = [];
    for (const token of tokenize(line)) {
      if (token.kind === 'text') {
        const last = segments[segments.length - 1];
        if (typeof last === 'string') {
          segments[segments.length - 1] = last + token.text;
        } else {
          segments.push(token.text);
        }
        continue;
      }
      const note = notes.get(token.id);
      if (note && isFootnote(note)) {
        segments.push({ note: tokenize(note.text).map((t) => (t.kind === 'text' ? t.text : '')).join('') });
      }
    }
    // a paragraph left with nothing (only a working note) is not exported
    if (segments.some((s) => typeof s !== 'string' || s.trim() !== '')) {
      result.push(segments);
    }
  }
  const authorNotes = [...notes.values()].filter((n) => !isFootnote(n)).map((n) => n.text);
  return {
    kind: 'text',
    id: text.id,
    title: text.title,
    paragraphs: result,
    ...(authorNotes.length > 0 ? { authorNotes } : {}),
  };
}

export interface BookSelection {
  /** Ids of sections and texts to export. Absent or empty: the whole work. A section brings everything in it. */
  readonly ids?: readonly string[] | undefined;
}

/**
 * The work as the plan orders it (the narrative order, T18). Texts outside the plan are not part of the work.
 * A selected section brings its content; a section is kept around a selected text so the hierarchy stays right.
 */
export function buildBook(
  plan: readonly PlanNode[],
  texts: ReadonlyMap<string, Loaded<WyonText>>,
  selection: BookSelection = {},
): (SectionNode | TextNode)[] {
  const chosen = selection.ids && selection.ids.length > 0 ? new Set(selection.ids) : null;

  const walk = (nodes: readonly PlanNode[], inside: boolean): (SectionNode | TextNode)[] => {
    const out: (SectionNode | TextNode)[] = [];
    for (const node of nodes) {
      const selected = inside || chosen === null || chosen.has(node.id);
      if (node.kind === 'section') {
        const children = walk(node.children, selected);
        if (selected || children.length > 0) {
          out.push({ kind: 'section', title: node.title, children });
        }
        continue;
      }
      const text = texts.get(node.id);
      if (selected && text) {
        out.push(textToNode(text.value));
      }
    }
    return out;
  };
  return walk(plan, false);
}
