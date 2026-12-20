import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { nextVersion, parseToml } from './changeset.mjs';

const SCRIPT = fileURLToPath(new URL('./changeset.mjs', import.meta.url));
const GENERATED = 'apps/ui/src/app/changelog/journal.generated.ts';
const json = (value) => `${JSON.stringify(value, null, 2)}\n`;

let root;
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' });
const read = (path) => readFileSync(join(root, path), 'utf8');
const write = (path, content) => {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), content);
};
const run = (...args) => spawnSync(process.execPath, [SCRIPT, ...args], { cwd: root, encoding: 'utf8' });
const ok = (...args) => {
  const result = run(...args);
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
};
const commit = (message) => {
  git('add', '-A');
  git('commit', '-q', '-m', message);
};
const add = (type, en, fr) => ok('add', '--type', type, '--message', en, '--fr', fr);
const changesets = () => readdirSync(join(root, '.changeset')).filter((n) => n.endsWith('.toml'));

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'changeset-'));
  git('init', '-q');
  git('config', 'user.name', 'Test');
  git('config', 'user.email', 'test@example.test');
  git('config', 'commit.gpgsign', 'false');
  git('config', 'core.autocrlf', 'false');
  write(
    'package.json',
    json({ version: '0.0.0', repository: { url: 'git+https://github.com/o/r.git' } }),
  );
  write('apps/shell/package.json', json({ version: '0.0.0' }));
  write(
    'package-lock.json',
    json({
      version: '0.0.0',
      packages: { '': { version: '0.0.0' }, 'apps/shell': { version: '0.0.0' } },
    }),
  );
  write('.changeset/README.md', 'readme\n');
  commit('init');
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('nextVersion', () => {
  it('follows the types of the changes', () => {
    assert.equal(nextVersion('0.0.0', new Set(['feature'])), '0.1.0');
    assert.equal(nextVersion('0.1.2', new Set(['fix', 'change'])), '0.1.3');
    assert.equal(nextVersion('0.1.2', new Set(['breaking'])), '0.2.0');
    assert.equal(nextVersion('1.2.3', new Set(['removed', 'fix'])), '2.0.0');
    assert.equal(nextVersion('1.2.3', new Set(['feature'])), '1.3.0');
  });
});

describe('add', () => {
  it('writes a changeset named after the English text', () => {
    add('fix', 'Fix the "export" \\ path', "Corrige l'export");
    assert.deepEqual(changesets(), ['fix-the-export-path.toml']);
    const data = parseToml(read('.changeset/fix-the-export-path.toml'));
    assert.equal(data.type, 'fix');
    assert.equal(data.en.trim(), 'Fix the "export" \\ path');
    assert.equal(data.fr.trim(), "Corrige l'export");
  });

  it('allows no text for the type none', () => {
    ok('add', '--type', 'none');
    assert.deepEqual(changesets(), ['none.toml']);
  });

  it('requires both languages', () => {
    const result = run('add', '--type', 'fix', '--message', 'Only English');
    assert.equal(result.status, 1);
    assert.match(result.stderr, /--fr/);
  });

  it('refuses an unknown type, HTML and headings', () => {
    assert.match(run('add', '--type', 'other').stderr, /unknown type/);
    assert.match(run('add', '--type', 'fix', '--message', '<b>a</b>', '--fr', 'a').stderr, /HTML/);
    assert.match(run('add', '--type', 'fix', '--message', '# a', '--fr', 'a').stderr, /headings/);
  });
});

describe('check', () => {
  let base;
  beforeEach(() => {
    base = git('rev-parse', 'HEAD').trim();
  });

  it('fails without a changeset', () => {
    const result = run('check', '--base', base);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /no changeset added/);
  });

  it('accepts a committed or uncommitted changeset', () => {
    ok('add', '--type', 'none');
    assert.match(ok('check', '--base', base), /none\.toml/);
    commit('add');
    assert.match(ok('check', '--base', base), /none\.toml/);
  });

  it('accepts a release', () => {
    write('package.json', json({ version: '0.1.0' }));
    assert.match(ok('check', '--base', base), /Release of version 0\.1\.0/);
  });

  it('reports an invalid changeset', () => {
    write('.changeset/bad.toml', 'type = "fix"\nen = "a"\n');
    const result = run('check', '--base', base);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /bad\.toml: fr: the description is empty/);
  });
});

describe('release', () => {
  beforeEach(() => {
    add('fix', 'Fix it', 'Corrigé');
    commit('fix something (#4)');
    add('feature', 'First "public" release', 'Première version publique');
    ok('add', '--type', 'none');
  });

  it('writes nothing in a dry run', () => {
    assert.match(ok('release', '--dry-run'), /0\.0\.0 -> 0\.1\.0/);
    assert.equal(changesets().length, 3);
    assert.equal(existsSync(join(root, 'changelog.toml')), false);
  });

  it('writes the versions, the changelogs and the embedded journal', () => {
    ok('release');
    assert.deepEqual(changesets(), []);
    assert.equal(JSON.parse(read('package.json')).version, '0.1.0');
    assert.equal(JSON.parse(read('apps/shell/package.json')).version, '0.1.0');
    const lock = JSON.parse(read('package-lock.json'));
    assert.deepEqual(
      [lock.version, lock.packages[''].version, lock.packages['apps/shell'].version],
      ['0.1.0', '0.1.0', '0.1.0'],
    );
    assert.match(read('CHANGELOG.md'), /### Features\n\n- First "public" release/);
    assert.match(read('CHANGELOG.md'), /Fix it \(\[#4\]\(https:\/\/github.com\/o\/r\/pull\/4\)\)/);
    assert.match(read('CHANGELOG.fr.md'), /### Correctifs\n\n- Corrigé/);
    const module = read(GENERATED);
    const embedded = JSON.parse(module.slice(module.indexOf('= [') + 2, module.lastIndexOf(';')));
    assert.equal(embedded[0].version, '0.1.0');
    assert.deepEqual(embedded[0].entries[0], { type: 'fix', en: 'Fix it', fr: 'Corrigé' });
  });

  it('prints the notes of a version and renders again', () => {
    ok('release', '--as', '1.0.0');
    assert.match(ok('notes', '1.0.0'), /^## Features/);
    assert.equal(run('notes', '2.0.0').status, 1);
    const before = read(GENERATED);
    rmSync(join(root, GENERATED));
    ok('render');
    assert.equal(read(GENERATED), before);
  });

  it('changes nothing when the versions disagree', () => {
    write('apps/shell/package.json', json({ version: '9.9.9' }));
    const result = run('release');
    assert.equal(result.status, 1);
    assert.match(result.stderr, /apps\/shell\/package\.json/);
    assert.equal(changesets().length, 3);
    assert.equal(JSON.parse(read('package.json')).version, '0.0.0');
  });

  it('refuses a version that does not grow', () => {
    assert.match(run('release', '--as', '0.0.0').stderr, /must be greater/);
  });
});
