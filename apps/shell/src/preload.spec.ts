import { build } from 'esbuild';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * The preload runs in a sandbox that can only load `electron` (and a few built-ins). A dependency that needs
 * Node (such as `yaml`, which reads `process`) makes the whole script fail, and `window.wyon` never appears.
 */
describe('the preload bundle', () => {
  it('only requires electron and stays small', async () => {
    const result = await build({
      entryPoints: [join(import.meta.dirname, 'preload.ts')],
      bundle: true,
      platform: 'node',
      format: 'cjs',
      external: ['electron'],
      write: false,
      metafile: true,
      logLevel: 'silent',
    });
    const inputs = Object.keys(result.metafile.inputs);
    expect(inputs.filter((input) => input.includes('node_modules'))).toEqual([]);
    const code = result.outputFiles[0]!.text;
    expect([...code.matchAll(/require\("([^"]+)"\)/g)].map((m) => m[1])).toEqual(['electron']);
    expect(code.length).toBeLessThan(40_000);
  });
});
