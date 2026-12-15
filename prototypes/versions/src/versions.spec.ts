import { mkdtemp, readFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { applyHunk, diffHunks, diffStats } from './diff';
import { compareWithCurrent, listVersions, readVersion, saveVersion } from './versions';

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

describe('versions on disk', () => {
  async function setup(): Promise<{ file: string }> {
    const dir = await mkdtemp(join(tmpdir(), 'wyon-versions-'));
    return { file: join(dir, 'textes', 'chapter-1.md') };
  }
  const t = (n: number): Date => new Date(Date.UTC(2026, 11, 15, 10, 0, n));

  it('saves a readable snapshot next to the file, named by text id', async () => {
    const { file } = await setup();
    const id = await saveVersion(file, 'txt-1', OLD, t(1));
    expect(id).toBe('2026-12-15T10-00-01-000');
    expect(await readFile(join(file, '..', '.versions', 'txt-1', `${id}.md`), 'utf8')).toBe(OLD);
  });

  it('does not save when nothing changed since the last version', async () => {
    const { file } = await setup();
    await saveVersion(file, 'txt-1', OLD, t(1));
    expect(await saveVersion(file, 'txt-1', OLD, t(2))).toBeNull();
    expect(await readdir(join(file, '..', '.versions', 'txt-1'))).toHaveLength(1);
  });

  it('keeps the 10 most recent versions by default, or any configured number', async () => {
    const { file } = await setup();
    for (let i = 0; i < 14; i++) {
      await saveVersion(file, 'txt-1', `version ${i}\n`, t(i));
    }
    const names = (await readdir(join(file, '..', '.versions', 'txt-1'))).sort();
    expect(names).toHaveLength(10);
    expect(await readVersion(file, 'txt-1', names[0].slice(0, -3))).toBe('version 4\n');
    await saveVersion(file, 'txt-1', 'version 14\n', t(14), 3);
    expect(await readdir(join(file, '..', '.versions', 'txt-1'))).toHaveLength(3);
  });

  it('an unlimited setting (0) keeps everything', async () => {
    const { file } = await setup();
    for (let i = 0; i < 12; i++) {
      await saveVersion(file, 'txt-1', `v${i}\n`, t(i), 0);
    }
    expect(await readdir(join(file, '..', '.versions', 'txt-1'))).toHaveLength(12);
  });

  it('two saves in the same millisecond do not overwrite each other', async () => {
    const { file } = await setup();
    await saveVersion(file, 'txt-1', 'a\n', t(1));
    await saveVersion(file, 'txt-1', 'b\n', t(1));
    expect(await readdir(join(file, '..', '.versions', 'txt-1'))).toHaveLength(2);
  });

  it('lists versions newest first with additions and removals since each one', async () => {
    const { file } = await setup();
    await saveVersion(file, 'txt-1', OLD, t(1));
    await saveVersion(file, 'txt-1', 'Marie walked.\n', t(2));
    const list = await listVersions(file, 'txt-1', NOW);
    expect(list.map((v) => v.savedAt.toISOString())).toEqual(['2026-12-15T10:00:02.000Z', '2026-12-15T10:00:01.000Z']);
    expect(list[1]).toMatchObject({ added: 8, removed: 1 });
    expect(list[0].added).toBeGreaterThan(list[1].added);
  });

  it('lists nothing for a text without history', async () => {
    const { file } = await setup();
    expect(await listVersions(file, 'unknown', 'x')).toEqual([]);
  });

  it('compares a stored version with the current text, then restores one block', async () => {
    const { file } = await setup();
    const id = (await saveVersion(file, 'txt-1', OLD, t(1)))!;
    const hunks = await compareWithCurrent(file, 'txt-1', id, NOW);
    expect(hunks).toHaveLength(2);
    expect(applyHunk(NOW, hunks[1])).toBe(NOW.replace('Then she went home.\n', ''));
  });
});
