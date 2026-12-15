import type { Node as PmNode } from '@tiptap/pm/model';

/** Prose of a document as the writing aids read it, with the way back to document positions. */
export interface PlainDoc {
  /** One paragraph per line. A note reference counts as one space. */
  readonly text: string;
  /** Document range of the plain range `[start, end)`; null when it falls outside the text. */
  rangeOf(start: number, end: number): { readonly from: number; readonly to: number } | null;
}

interface Segment {
  /** Offset in `text` of the first character. */
  readonly offset: number;
  /** Document position of that character. */
  readonly pos: number;
  readonly length: number;
}

export function plainDoc(doc: PmNode): PlainDoc {
  let text = '';
  const segments: Segment[] = [];
  let first = true;
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;
    if (!first) text += '\n';
    first = false;
    node.forEach((child, offset) => {
      const at = pos + 1 + offset;
      if (child.isText) {
        const value = child.text ?? '';
        segments.push({ offset: text.length, pos: at, length: value.length });
        text += value;
      } else {
        text += ' ';
      }
    });
    return false;
  });

  const segmentAt = (offset: number): Segment | undefined => {
    let low = 0;
    let high = segments.length - 1;
    while (low <= high) {
      const mid = (low + high) >> 1;
      const segment = segments[mid]!;
      if (offset < segment.offset) high = mid - 1;
      else if (offset >= segment.offset + segment.length) low = mid + 1;
      else return segment;
    }
    return undefined;
  };

  return {
    text,
    rangeOf(start, end) {
      const a = segmentAt(start);
      const b = segmentAt(end - 1);
      if (!a || !b || end <= start) return null;
      return { from: a.pos + (start - a.offset), to: b.pos + (end - 1 - b.offset) + 1 };
    },
  };
}
