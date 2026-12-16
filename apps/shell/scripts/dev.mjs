// Dev mode: Angular dev server (live reload) + Electron loading it. Ctrl+C stops both.
import { spawn, spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const uiRoot = join(root, '..', 'ui');
const url = 'http://localhost:4200';

const build = spawnSync('node', [join(root, 'scripts', 'build.mjs'), '--dev'], { stdio: 'inherit' });
if (build.status !== 0) process.exit(build.status ?? 1);

const ui = spawn('npx', ['ng', 'serve', '--port', '4200'], { cwd: uiRoot, stdio: 'inherit' });
let electron = null;
const stop = (code = 0) => {
  ui.kill();
  electron?.kill();
  process.exit(code);
};
process.on('SIGINT', () => stop());
process.on('SIGTERM', () => stop());
ui.on('exit', (code) => stop(code ?? 0));

for (let i = 0; i < 240; i++) {
  try {
    if ((await fetch(url)).ok) break;
  } catch {
    // server not ready yet
  }
  await new Promise((resolve) => setTimeout(resolve, 500));
}
electron = spawn('npx', ['electron', '.'], { cwd: root, stdio: 'inherit', env: { ...process.env, WYON_DEV_URL: url } });
electron.on('exit', (code) => stop(code ?? 0));
