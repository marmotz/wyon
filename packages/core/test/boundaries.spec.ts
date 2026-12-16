import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(import.meta.dirname, '..', '..', '..');
const CORE = join(ROOT, 'packages', 'core');
/** The JavaScript entry points of the tools, run with the current Node: no `.bin` shim, which is a `.cmd` file on Windows. */
const TSC = join(ROOT, 'node_modules', 'typescript', 'bin', 'tsc');
const DEPCRUISE = join(ROOT, 'node_modules', 'dependency-cruiser', 'bin', 'dependency-cruiser.mjs');

function tscOn(source: string): { status: number | null; output: string } {
  const dir = mkdtempSync(join(tmpdir(), 'wyon-purity-'));
  writeFileSync(join(dir, 'probe.ts'), source);
  writeFileSync(join(dir, 'tsconfig.json'), JSON.stringify({ extends: join(CORE, 'tsconfig.json'), include: ['probe.ts'] }));
  const run = spawnSync(process.execPath, [TSC, '--noEmit', '-p', dir], { encoding: 'utf8' });
  return { status: run.status, output: run.stdout + run.stderr };
}

describe('the core is compiled without DOM and Node types', () => {
  it('accepts plain TypeScript', () => {
    expect(tscOn('export const ok: number = [1, 2].length;\n').status).toBe(0);
  });

  it('refuses a Node import', () => {
    const run = tscOn("import { readFileSync } from 'node:fs';\nexport const x = readFileSync;\n");
    expect(run.status).not.toBe(0);
    expect(run.output).toContain("node:fs");
  });

  it('refuses the DOM', () => {
    const run = tscOn('export const x = document.title;\n');
    expect(run.status).not.toBe(0);
    expect(run.output).toContain('document');
  });

  it('refuses the Node global process', () => {
    expect(tscOn('export const x = process.env;\n').status).not.toBe(0);
  });
});

describe('dependency rules (dependency-cruiser)', () => {
  function cruise(files: Record<string, string>): { status: number | null; output: string } {
    const dir = mkdtempSync(join(tmpdir(), 'wyon-cruise-'));
    mkdirSync(join(dir, 'packages'));
    mkdirSync(join(dir, 'apps'));
    for (const [path, content] of Object.entries(files)) {
      mkdirSync(join(dir, path, '..'), { recursive: true });
      writeFileSync(join(dir, path), content);
    }
    const run = spawnSync(process.execPath, [DEPCRUISE, '--config', join(ROOT, '.dependency-cruiser.cjs'), 'packages', 'apps'], { cwd: dir, encoding: 'utf8' });
    return { status: run.status, output: run.stdout + run.stderr };
  }

  it('passes a clean tree', () => {
    const run = cruise({ 'packages/core/src/a.ts': 'export const a = 1;\n', 'apps/ui/src/b.ts': "import { a } from '../../../packages/core/src/a';\nexport const b = a;\n" });
    expect(run.status).toBe(0);
  });

  it('blocks the core importing Node or Electron', () => {
    const run = cruise({ 'packages/core/src/bad.ts': "import 'node:fs';\nimport 'electron';\n" });
    expect(run.status).not.toBe(0);
    expect(run.output).toContain('core-no-node-builtins');
    expect(run.output).toContain('core-is-pure');
  });

  it('blocks the core importing an app', () => {
    const run = cruise({ 'packages/core/src/bad.ts': "import '../../../apps/ui/src/x';\n", 'apps/ui/src/x.ts': 'export const x = 1;\n' });
    expect(run.output).toContain('core-no-apps');
  });

  it('blocks the interface importing the shell, and the shell importing the interface', () => {
    const ui = cruise({ 'apps/ui/src/bad.ts': "import '../../shell/src/main';\n", 'apps/shell/src/main.ts': 'export const m = 1;\n' });
    expect(ui.output).toContain('ui-never-touches-shell-or-node');
    const shell = cruise({ 'apps/shell/src/bad.ts': "import '../../ui/src/app';\n", 'apps/ui/src/app.ts': 'export const a = 1;\n' });
    expect(shell.output).toContain('shell-never-touches-ui');
  });

  it('blocks the interface using Node', () => {
    expect(cruise({ 'apps/ui/src/bad.ts': "import 'node:fs';\n" }).output).toContain('ui-no-node-builtins');
  });
});
