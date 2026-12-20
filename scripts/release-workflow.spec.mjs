import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const workflow = read('.github/workflows/release.yml');

test('every action of the release workflow is pinned to a commit', () => {
  const uses = workflow.match(/uses: .*/g);
  assert.ok(uses.length > 0);
  for (const line of uses) {
    assert.match(line, /^uses: [\w./-]+@[0-9a-f]{40} # v\d+\.\d+\.\d+\s*$/);
  }
});

test('the release is only started by hand', () => {
  const triggers = workflow.match(/^on:\r?\n((?:[ \t]+.*\r?\n)+)/m)[1];
  assert.equal(triggers.trim(), 'workflow_dispatch:');
});

test('only the publish job may write to the repository', () => {
  assert.equal(workflow.match(/contents: write/g).length, 1);
  assert.ok(workflow.indexOf('contents: write') > workflow.indexOf('\n  publish:'));
});

test('every installer format of the shell is uploaded', () => {
  const { build } = JSON.parse(read('apps/shell/package.json'));
  const extensions = { nsis: 'exe' };
  for (const target of [build.linux, build.win, build.mac].flatMap(({ target }) => target)) {
    assert.ok(workflow.includes(`apps/shell/release/*.${extensions[target] ?? target}\n`), target);
  }
});
