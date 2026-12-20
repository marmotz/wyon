import { describe, expect, it } from 'vitest';
import { parseInline, parseMarkdown } from './markdown';

describe('changelog Markdown', () => {
  it('reads bold and code, and keeps only the label of a link', () => {
    expect(parseInline('a **b `c`** [d](https://example.com)')).toEqual([
      { text: 'a ', bold: false, code: false },
      { text: 'b ', bold: true, code: false },
      { text: 'c', bold: true, code: true },
      { text: ' d', bold: false, code: false },
    ]);
  });

  it('reads paragraphs, lists and wrapped lines', () => {
    const blocks = parseMarkdown('One\ntwo\n\n- a\n  more\n- b\n\n1. c\n\n<img src=x>');
    expect(blocks.map((b) => b.kind)).toEqual(['p', 'ul', 'ol', 'p']);
    expect(blocks[0]).toMatchObject({ segments: [{ text: 'One two' }] });
    expect(blocks[1]).toMatchObject({ items: [[{ text: 'a more' }], [{ text: 'b' }]] });
    expect(blocks[3]).toMatchObject({ segments: [{ text: '<img src=x>' }] });
  });
});
