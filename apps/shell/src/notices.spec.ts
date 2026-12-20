import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildNotices, collectBundledPackages, parseAngularNotices, renderNotices } from '../scripts/notices.mjs';

const separator = '-'.repeat(80);
const angular = `\n${separator}\nPackage: rxjs\nLicense: "Apache-2.0"\n\nApache text\n${separator}\nPackage: tslib\nLicense: "0BSD"\n\nBSD text\n${separator}\n`;

describe('third-party notices', () => {
  let root: string;
  const metafile = { inputs: { 'src/main.ts': {}, '../node_modules/@scope/lib/dist/a.js': {}, '../node_modules/@scope/lib/dist/b.js': {} } };

  beforeAll(() => {
    root = mkdtempSync(join(tmpdir(), 'wyon-notices-'));
    const lib = join(root, 'node_modules', '@scope', 'lib');
    mkdirSync(lib, { recursive: true });
    mkdirSync(join(root, 'shell'));
    writeFileSync(join(lib, 'package.json'), JSON.stringify({ name: '@scope/lib', license: 'MIT' }));
    writeFileSync(join(lib, 'LICENSE.md'), 'Lib licence text\n');
    writeFileSync(join(root, '3rdpartylicenses.txt'), angular);
  });

  afterAll(() => rmSync(root, { recursive: true, force: true }));

  it('reads the entries of the Angular licence file', () => {
    expect(parseAngularNotices(angular)).toEqual([
      { name: 'rxjs', license: 'Apache-2.0', text: 'Apache text' },
      { name: 'tslib', license: '0BSD', text: 'BSD text' },
    ]);
  });

  it('lists each bundled package once with its licence file', () => {
    expect(collectBundledPackages(metafile, join(root, 'shell'))).toEqual([
      { name: '@scope/lib', license: 'MIT', text: 'Lib licence text' },
    ]);
  });

  it('drops duplicates and sorts by name', () => {
    const entry = { name: 'b', license: 'MIT', text: 't' };
    const out = renderNotices([entry, { name: 'a', license: 'ISC', text: '' }, { ...entry }]);
    expect(out.match(/Package: b/g)).toHaveLength(1);
    expect(out.indexOf('Package: a')).toBeLessThan(out.indexOf('Package: b'));
  });

  it('merges the interface, main process and copied sources', () => {
    const out = buildNotices({ angularFile: join(root, '3rdpartylicenses.txt'), metafile, baseDir: join(root, 'shell') });
    for (const name of ['rxjs', 'tslib', '@scope/lib', 'Feather']) expect(out).toContain(`Package: ${name}`);
  });

  it('fails without the Angular licence file', () => {
    expect(() => buildNotices({ angularFile: join(root, 'missing'), metafile, baseDir: root })).toThrow('Build the interface first');
  });
});
