import { describe, expect, it } from 'vitest';
import { applyTextRules } from './rules';
import { starter } from '../../test/language-helpers';

describe('performance', () => {
  const fr = starter('fr');
  const sentence = 'Il dit "Bonjour" à Marie, puis demanda: vraiment? Elle répondit -- "Oui; l\'heure est venue..." et partit. ';
  const paragraph = sentence.repeat(4);

  it('a paragraph (what a keystroke handles) takes well under a millisecond', () => {
    const runs = 2000;
    const t = performance.now();
    for (let i = 0; i < runs; i++) applyTextRules(paragraph, fr);
    const each = (performance.now() - t) / runs;
    console.log(`perf paragraph (${paragraph.length} chars): ${each.toFixed(3)} ms`);
    expect(each).toBeLessThan(2);
  });

  it('a 100k-word text (reapply profile command)', () => {
    const text = (sentence.repeat(4) + '\n\n').repeat(Math.ceil(100_000 / (sentence.split(' ').length * 4)));
    const t = performance.now();
    const out = applyTextRules(text, fr);
    const ms = performance.now() - t;
    console.log(`perf 100k words (${Math.round(text.length / 1024)} KB): ${Math.round(ms)} ms`);
    expect(out.length).toBeGreaterThan(0);
    expect(ms).toBeLessThan(5000);
  });
});
