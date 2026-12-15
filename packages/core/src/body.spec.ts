import { describe, expect, it } from 'vitest';
import { countWords, plainLine, rawRange, readableText, splitBody, tokenize } from './body';

describe('splitBody', () => {
  it('separates prose lines from note definitions and reads their flags', () => {
    const { paragraphs, notes } = splitBody('First.\n\nSecond[^a].\r\n[^a]: {author todo} a working note\n[^b]: A footnote\n[^a]: duplicate, ignored\n');
    expect(paragraphs).toEqual(['First.', 'Second[^a].']);
    expect([...notes.values()]).toEqual([
      { id: 'a', flags: ['author', 'todo'], text: 'a working note' },
      { id: 'b', flags: [], text: 'A footnote' },
    ]);
  });
});

describe('tokenize and readable text', () => {
  it('reads commented passages, links and note references', () => {
    const line = 'A {==passage==}{>>why?<<} and {>>lone<<}a [link](wyon:fiche/x)[^n1] end';
    expect(tokenize(line).map((t) => (t.kind === 'text' ? t.text : `ref:${t.id}`))).toEqual(['A ', 'passage', ' and ', 'a ', 'link', 'ref:n1', ' end']);
    expect(readableText(line)).toBe('A passage and a link end');
  });

  it('keeps the position of each piece in the raw line', () => {
    const line = 'x {==ab==}{>>c<<} y';
    const passage = tokenize(line).find((t) => t.kind === 'text' && t.text === 'ab')!;
    expect(passage).toMatchObject({ raw: 5, outer: [2, 17] });
    expect(line.slice(5, 7)).toBe('ab');
  });

  it('plain text shows a note reference as [^] and maps back to the raw line', () => {
    const line = 'dawn, [^n1]counting';
    const p = plainLine(line);
    expect(p.plain).toBe('dawn, [^]counting');
    expect(rawRange(p, p.plain.indexOf('[^]'), p.plain.indexOf('[^]') + 2)).toEqual([6, 11]);
    expect(rawRange(p, 0, 3)).toEqual([0, 4]);
  });
});

describe('countWords', () => {
  it('counts prose and footnotes, not working notes, comments or markup', () => {
    const body = 'One two {==three==}{>>four five six<<}.[^a]\n\nL’homme libre, well-known.\n\n[^a]: Seven eight\n[^b]: {review} nine ten\n[^c]: {author} eleven\n';
    // One two three | L’homme libre well-known | Seven eight
    expect(countWords(body)).toBe(3 + 3 + 2);
  });

  it('counts nothing for an empty text and handles non-Latin letters and digits', () => {
    expect(countWords('')).toBe(0);
    expect(countWords('  \n\n')).toBe(0);
    expect(countWords('Привет мир 42 — fin')).toBe(4);
  });
});
