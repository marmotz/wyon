import { describe, expect, it } from 'vitest';
import { createWyonEditor } from './format/editor-factory';
import { plainDoc } from './plain-text';

describe('plainDoc', () => {
  it('reads paragraphs as lines and maps a plain range back to the document', () => {
    const editor = createWyonEditor({ content: 'Premier mot *italique* fin.\n\nSecond[^n1] paragraphe.' });
    const plain = plainDoc(editor.state.doc);
    expect(plain.text).toBe('Premier mot italique fin.\nSecond  paragraphe.');
    const start = plain.text.indexOf('italique');
    const range = plain.rangeOf(start, start + 'italique'.length)!;
    expect(editor.state.doc.textBetween(range.from, range.to)).toBe('italique');
    const second = plain.text.indexOf('paragraphe');
    const range2 = plain.rangeOf(second, second + 'paragraphe'.length)!;
    expect(editor.state.doc.textBetween(range2.from, range2.to)).toBe('paragraphe');
    editor.destroy();
  });

  it('maps a word that crosses a formatting change', () => {
    const editor = createWyonEditor({ content: 'Un mot**gras**fin ici.' });
    const plain = plainDoc(editor.state.doc);
    const start = plain.text.indexOf('motgrasfin');
    const range = plain.rangeOf(start, start + 'motgrasfin'.length)!;
    expect(editor.state.doc.textBetween(range.from, range.to)).toBe('motgrasfin');
    editor.destroy();
  });

  it('gives null outside the text and for an empty range', () => {
    const editor = createWyonEditor({ content: 'Court.' });
    const plain = plainDoc(editor.state.doc);
    expect(plain.rangeOf(50, 60)).toBeNull();
    expect(plain.rangeOf(2, 2)).toBeNull();
    editor.destroy();
  });
});
