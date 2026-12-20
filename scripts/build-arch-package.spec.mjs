import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./build-arch-package.sh', import.meta.url));
const { version } = JSON.parse(readFileSync(new URL('../apps/shell/package.json', import.meta.url), 'utf8'));
// The package is only built on Linux.
const options = { skip: process.platform !== 'linux' };

/** Runs the script with stubbed tools; makepkg keeps a copy of what it was given. */
function run(args, context) {
  const dir = mkdtempSync(join(tmpdir(), 'wyon-arch-'));
  context.after(() => rmSync(dir, { recursive: true, force: true }));
  const stub = (name, body) => {
    const path = join(dir, name);
    writeFileSync(path, `#!/bin/sh\n${body}\n`);
    chmodSync(path, 0o755);
    return path;
  };
  mkdirSync(join(dir, 'unpacked'));
  writeFileSync(join(dir, 'unpacked', 'wyon'), '');
  const result = spawnSync('bash', [script, ...args], {
    encoding: 'utf8',
    env: {
      ...process.env,
      DIST_DIR: join(dir, 'dist'),
      UNPACKED_DIR: join(dir, 'unpacked'),
      NPM: stub('npm', ':'),
      NPX: stub('npx', ':'),
      MAKEPKG: stub(
        'makepkg',
        `if [ "$1" = --packagelist ]; then echo "$PKGDEST/wyon.pkg.tar.zst"; else cp -r . "${dir}/seen"; fi`,
      ),
    },
  });
  return { ...result, dir };
}

test('builds the package of the current version', options, (context) => {
  const { status, stdout, stderr, dir } = run(['2'], context);
  assert.equal(status, 0, stderr);
  assert.equal(stdout.trim(), join(dir, 'dist', 'wyon.pkg.tar.zst'));
  const pkgbuild = readFileSync(join(dir, 'seen', 'PKGBUILD'), 'utf8');
  assert.ok(pkgbuild.includes(`pkgver=${version}\npkgrel=2\n`));
  for (const file of ['app/wyon', 'wyon.desktop', 'wyon.svg', 'LICENSE']) {
    readFileSync(join(dir, 'seen', file));
  }
});

test('refuses an invalid revision', options, (context) => {
  const { status, stderr } = run(['0'], context);
  assert.equal(status, 1);
  assert.match(stderr, /usage/);
});
