import { describe, expect, it } from 'vitest';
import { applyHunk, applyHunks, diffHunks, diffStats } from './diff';

const OLD = 'Marie walked along the harbour at dawn.\nThe fog lifted slowly and the old lighthouse appeared.\nShe counted the boats.\n';
const NOW = 'Marie walked along the harbour at dawn.\nThe fog lifted slowly and the ancient lighthouse appeared above the roofs.\nShe counted the boats.\nThen she went home.\n';

/** Applies every hunk one by one, recomputing after each, as the screen does. */
function restoreAll(old: string, current: string, gap = 3): string {
  let text = current;
  for (let guard = 0; guard < 10_000; guard++) {
    const hunks = diffHunks(old, text, gap);
    if (hunks.length === 0) {
      return text;
    }
    text = applyHunk(text, hunks[hunks.length - 1]);
  }
  throw new Error('did not converge');
}

describe('diffHunks', () => {
  it('is empty for identical texts', () => {
    expect(diffHunks(OLD, OLD)).toEqual([]);
    expect(diffStats(OLD, OLD)).toEqual({ added: 0, removed: 0 });
  });

  it('gives readable blocks with offsets in the current text', () => {
    const hunks = diffHunks(OLD, NOW, 0);
    expect(hunks.map((h) => [h.oldText.trim(), h.newText.trim()])).toEqual([
      ['old', 'ancient'],
      ['', 'above the roofs'],
      ['', 'Then she went home.'],
    ]);
    for (const h of hunks) {
      expect(NOW.slice(h.start, h.end)).toBe(h.newText);
    }
  });

  it('counts words added and removed', () => {
    expect(diffStats(OLD, NOW)).toEqual({ added: 8, removed: 1 });
  });

  it('merges changes separated by a short gap and keeps distant ones apart', () => {
    const a = 'one two three four five six seven eight nine ten eleven twelve';
    const b = 'one TWO three four FIVE six seven eight nine ten eleven TWELVE';
    expect(diffHunks(a, b, 3)).toHaveLength(2);
    expect(diffHunks(a, b, 0)).toHaveLength(3);
    expect(diffHunks(a, b, 20)).toHaveLength(1);
    const merged = diffHunks(a, b, 3)[0];
    expect(merged.oldText).toBe('two three four five');
    expect(merged.newText).toBe('TWO three four FIVE');
  });

  it('does not merge across a blank line', () => {
    const a = 'alpha one\n\nbeta two';
    const b = 'alpha ONE\n\nbeta TWO';
    expect(diffHunks(a, b, 3)).toHaveLength(2);
  });

  it('handles pure additions, pure deletions, empty texts and no trailing newline', () => {
    expect(diffHunks('', 'new text')).toMatchObject([{ oldText: '', newText: 'new text' }]);
    expect(diffHunks('old text', '')).toMatchObject([{ oldText: 'old text', newText: '' }]);
    expect(diffHunks('a b c', 'a b c d')[0].newText).toBe(' d');
  });

  it('works on Markdown syntax: notes and comments are ordinary words', () => {
    const a = 'He left.[^n1] Then {==it ended==}{>>check<<}.\n\n[^n1]: {todo} A note.';
    const b = 'He left.[^n1] Then {==it ended==}{>>checked<<}.\n\n[^n1]: {done} A note.';
    const hunks = diffHunks(a, b, 0);
    expect(hunks.length).toBeGreaterThan(0);
    expect(restoreAll(a, b, 0)).toBe(a);
  });
});

describe('applyHunk (restoration by block, D74)', () => {
  it('takes one block and leaves the others', () => {
    const hunks = diffHunks(OLD, NOW);
    expect(hunks).toHaveLength(2);
    const result = applyHunk(NOW, hunks[0]);
    expect(result).toContain('the old lighthouse appeared.');
    expect(result).toContain('Then she went home.');
  });

  it('taking every block in turn restores the old text exactly', () => {
    expect(restoreAll(OLD, NOW)).toBe(OLD);
    expect(restoreAll('', 'brand new\ntext\n')).toBe('');
    expect(restoreAll('everything\nwas here', '')).toBe('everything\nwas here');
    expect(restoreAll('a b c', 'a b c d')).toBe('a b c');
  });

  it('restores exactly on random edits (property test)', () => {
    let seed = 5;
    const rand = (): number => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
    const vocab = ['rain', 'harbour', 'Marie', 'Paul', 'letter', 'fog', 'door', 'quiet', 'night', 'bell'];
    for (let round = 0; round < 60; round++) {
      const paras = Array.from({ length: 1 + Math.floor(rand() * 8) }, () =>
        Array.from({ length: 1 + Math.floor(rand() * 25) }, () => vocab[Math.floor(rand() * vocab.length)]).join(' '),
      );
      const old = paras.join(rand() < 0.5 ? '\n' : '\n\n') + (rand() < 0.5 ? '\n' : '');
      const edited = old
        .split(' ')
        .filter(() => rand() > 0.1)
        .map((w) => (rand() < 0.1 ? vocab[Math.floor(rand() * vocab.length)] : w))
        .join(rand() < 0.2 ? '  ' : ' ');
      for (const gap of [0, 3, 50]) {
        expect(restoreAll(old, edited, gap)).toBe(old);
      }
    }
  });
});

describe('applyHunks (several blocks at once)', () => {
  it('taking every block in one call restores the old text exactly', () => {
    const hunks = diffHunks(OLD, NOW, 0);
    expect(hunks.length).toBeGreaterThan(1);
    expect(applyHunks(NOW, hunks)).toBe(OLD);
  });

  it('takes only the chosen blocks, whatever their order', () => {
    const hunks = diffHunks(OLD, NOW, 0);
    const result = applyHunks(NOW, [hunks[2], hunks[0]]);
    expect(result).toContain('the old lighthouse appeared above the roofs.');
    expect(result).not.toContain('Then she went home.');
  });

  it('does nothing without blocks', () => {
    expect(applyHunks(NOW, [])).toBe(NOW);
  });
});
