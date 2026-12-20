import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { reasonCode, REASON_CODES } from './reasons';

describe('reasonCode', () => {
  it('gives a code to a fixed reason and to one carrying a value', () => {
    expect(reasonCode('expected text')).toEqual({ code: 'expected-text' });
    expect(reasonCode('expected one of: a, b')).toEqual({ code: 'expected-one-of', value: 'a, b' });
    expect(reasonCode('something else')).toBeNull();
  });

  it('has a translation of every reason and of every problem code, in every pack', () => {
    const languages = join(__dirname, '../../../languages');
    const codes = [...readFileSync(join(__dirname, 'consistency.ts'), 'utf8').matchAll(/code: '([a-z-]+)'/g)].map((m) => m[1]!);
    const keys = [
      ...codes.map((c) => `consistency.message.${c}`),
      ...['sheet', 'text', 'entity'].map((w) => `consistency.message.broken-reference-${w}`),
      ...[...Object.values(REASON_CODES), 'expected-one-of', 'duplicate-id', 'cannot-be-read'].map((c) => `consistency.reason.${c}`),
    ];
    for (const code of readdirSync(languages, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name)) {
      const ui: Record<string, string> = JSON.parse(readFileSync(join(languages, code, 'ui.json'), 'utf8'));
      expect(keys.filter((k) => ui[k] === undefined), code).toEqual([]);
    }
  });

  it('knows every reason the readers write', () => {
    const files = readdirSync(__dirname).filter((n) => /^(entity|sheet|sheet-types|text|inbox|plan|meta|loader)\.ts$/.test(n));
    const written = files.flatMap((name) => {
      const source = readFileSync(join(__dirname, name), 'utf8');
      return [...source.matchAll(/(?:reason: |error: |\? null : )'([^']+)'/g)].map((m) => m[1]!);
    });
    expect(written.length).toBeGreaterThan(20);
    expect(written.filter((r) => reasonCode(r) === null)).toEqual([]);
  });
});
