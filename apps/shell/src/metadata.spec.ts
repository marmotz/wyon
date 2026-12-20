import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('package metadata', () => {
  const repo = join(__dirname, '..', '..', '..');
  const read = (path: string) => readFileSync(join(repo, path), 'utf8');
  const home = 'https://github.com/marmotz/wyon';
  const contact = 'WYON <contact@marmotz.dev>';

  it('describes the repository in the root package', () => {
    const root = JSON.parse(read('package.json'));
    // Bumped by each release: only check that electron-builder gets the same one.
    expect(root.version).toMatch(/^\d+\.\d+\.\d+$/);
    expect(JSON.parse(read('apps/shell/package.json')).version).toBe(root.version);
    expect(root.repository.url).toBe(`git+${home}.git`);
    expect(root.homepage).toBe(home);
    expect(root.bugs.url).toBe(`${home}/issues`);
  });

  it('names the settings folder wyon, not after the npm package', () => {
    // Electron names the userData folder (~/.config/<name>) after the top-level productName.
    expect(JSON.parse(read('apps/shell/package.json')).productName).toBe('wyon');
  });

  it('has no placeholder in the packaged application', () => {
    const shell = JSON.parse(read('apps/shell/package.json'));
    expect(shell.author).toBe(contact);
    expect(shell.build.linux.maintainer).toBe(contact);
    expect(shell.homepage).toBe(home);
    expect(shell.description).not.toMatch(/prototype/i);
    expect(read('apps/shell/package.json')).not.toContain('.invalid');
  });
});
