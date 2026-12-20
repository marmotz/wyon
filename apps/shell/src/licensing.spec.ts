import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('licensing', () => {
  const repo = join(__dirname, '..', '..', '..');
  const manifest = (path: string) => JSON.parse(readFileSync(join(repo, path, 'package.json'), 'utf8'));

  it('declares GPL-3.0-or-later in every package', () => {
    for (const path of ['.', 'apps/shell', 'apps/ui', 'packages/core', 'packages/exchange']) {
      expect(manifest(path).license).toBe('GPL-3.0-or-later');
    }
    expect(readFileSync(join(repo, 'LICENSE'), 'utf8')).toContain('GNU GENERAL PUBLIC LICENSE');
  });

  it('packages the licence and the notices', () => {
    expect(manifest('apps/shell').build.extraResources.map((r: { to: string }) => r.to)).toEqual([
      'LICENSE',
      'THIRD-PARTY-LICENSES.txt',
    ]);
  });
});
