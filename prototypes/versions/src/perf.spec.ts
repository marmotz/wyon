import { describe, expect, it } from 'vitest';
import { applyHunk, diffHunks, diffStats } from './diff';

function rng(seed: number): () => number {
  let s = seed;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}
const vocab = Array.from({ length: 3000 }, (_, i) => `w${i.toString(36)}x`);

function book(words: number, r: () => number): string[] {
  const paragraphs: string[] = [];
  for (let n = 0; n < words; ) {
    const len = 40 + Math.floor(r() * 80);
    paragraphs.push(Array.from({ length: len }, () => vocab[Math.floor(r() * vocab.length)]).join(' '));
    n += len;
  }
  return paragraphs;
}

function edit(paragraphs: string[], rate: number, r: () => number): string[] {
  return paragraphs.map((p) => (r() < rate ? p.split(' ').map((w) => (r() < 0.1 ? vocab[Math.floor(r() * vocab.length)] : w)).join(' ') : p));
}

describe('performance at book scale', () => {
  for (const [words, rate] of [
    [30_000, 0.02],
    [100_000, 0.02],
    [100_000, 0.2],
  ] as const) {
    it(`${words} words, ${rate * 100}% of paragraphs changed`, () => {
      const r = rng(1);
      const old = book(words, r);
      const current = edit(old, rate, r);
      const a = old.join('\n');
      const b = current.join('\n');
      let t = performance.now();
      const stats = diffStats(a, b);
      const statsMs = performance.now() - t;
      t = performance.now();
      const hunks = diffHunks(a, b);
      const hunksMs = performance.now() - t;
      t = performance.now();
      const restored = applyHunk(b, hunks[Math.floor(hunks.length / 2)]);
      const applyMs = performance.now() - t;
      console.log(
        `perf ${words} words ${rate * 100}%: stats ${Math.round(statsMs)} ms (+${stats.added} -${stats.removed}), hunks ${Math.round(hunksMs)} ms (${hunks.length} blocks), apply ${applyMs.toFixed(2)} ms; x10 list = ${Math.round(statsMs * 10)} ms`,
      );
      expect(restored).not.toBe(b);
      expect(statsMs).toBeLessThan(5_000);
    }, 60_000);
  }
});
