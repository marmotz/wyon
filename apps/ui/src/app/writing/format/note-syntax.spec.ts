import { describe, expect, it } from 'vitest';
import { isDone, joinProse, nextNoteId, noteKind, referenceOrder, renderNote, splitProse, withDone, withKind } from './note-syntax';

describe('splitProse', () => {
  it('takes the trailing definitions with their flags and leaves the prose', () => {
    const { prose, notes } = splitProse('Un mot[^n1] et[^a1] autre.\n\n[^n1]: Une note.\n[^a1]: {author todo} À vérifier.\n');
    expect(prose).toBe('Un mot[^n1] et[^a1] autre.');
    expect(notes).toEqual([
      { id: 'n1', flags: [], text: 'Une note.' },
      { id: 'a1', flags: ['author', 'todo'], text: 'À vérifier.' },
    ]);
  });

  it('keeps a definition-looking line in the middle of the prose', () => {
    const body = 'Avant.\n\n[^x]: au milieu\n\nAprès.\n';
    expect(splitProse(body).prose).toBe('Avant.\n\n[^x]: au milieu\n\nAprès.');
    expect(splitProse(body).notes).toEqual([]);
  });

  it('reads Windows line ends and an empty body', () => {
    expect(splitProse('A.\r\n\r\n[^a]: B\r\n').notes).toHaveLength(1);
    expect(splitProse('')).toEqual({ prose: '', notes: [] });
  });
});

describe('joinProse', () => {
  it('writes definitions in order of first reference and keeps orphans at the end', () => {
    const out = joinProse('A[^b] puis B[^a].', [
      { id: 'z', flags: [], text: 'orpheline' },
      { id: 'a', flags: [], text: 'deuxième' },
      { id: 'b', flags: ['author'], text: 'première' },
    ]);
    expect(out).toBe('A[^b] puis B[^a].\n\n[^b]: {author} première\n[^a]: deuxième\n[^z]: orpheline\n');
  });

  it('gives an empty body for nothing and no trailing blank for prose alone', () => {
    expect(joinProse('', [])).toBe('');
    expect(joinProse('Texte.', [])).toBe('Texte.\n');
  });

  it('reads back what it wrote', () => {
    const body = 'Texte[^n1].\n\n[^n1]: {review done} Relu.\n';
    const { prose, notes } = splitProse(body);
    expect(joinProse(prose, notes)).toBe(body);
    expect(renderNote(notes[0]!)).toBe('[^n1]: {review done} Relu.');
  });
});

describe('kinds and state of notes', () => {
  it('tells footnote, author and review notes apart', () => {
    expect(noteKind({ flags: [] })).toBe('footnote');
    expect(noteKind({ flags: ['todo'] })).toBe('footnote');
    expect(noteKind({ flags: ['author', 'todo'] })).toBe('author');
    expect(noteKind({ flags: ['review'] })).toBe('review');
  });

  it('marks a note as processed and back, keeping the other flags', () => {
    expect(withDone(['author', 'todo'], true)).toEqual(['author', 'done']);
    expect(withDone(['author', 'done'], false)).toEqual(['author', 'todo']);
    expect(withDone([], true)).toEqual(['done']);
    expect(isDone({ flags: withDone(['author'], true) })).toBe(true);
  });

  it('changes the sort of a note', () => {
    expect(withKind(['todo'], 'author')).toEqual(['author', 'todo']);
    expect(withKind(['author', 'todo'], 'footnote')).toEqual(['todo']);
    expect(withKind(['author'], 'review')).toEqual(['review']);
  });

  it('finds the references in order and a free identifier', () => {
    expect(referenceOrder('a[^n2] b[^n1] c[^n2] [^n3]: def')).toEqual(['n2', 'n1']);
    expect(nextNoteId(['n1', 'n2', 'n4'])).toBe('n3');
    expect(nextNoteId([])).toBe('n1');
  });
});
