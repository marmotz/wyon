import { build } from 'esbuild';
import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const uiOut = join(root, '..', 'ui', 'dist', 'ui', 'browser');
// `--dev`: the interface is served by the Angular dev server, so it is not copied.
const dev = process.argv.includes('--dev');
if (!dev && !existsSync(uiOut)) {
  console.error(`Build the interface first: ${uiOut} is missing (npm run build -w @wyon/ui).`);
  process.exit(1);
}
rmSync(join(root, 'dist'), { recursive: true, force: true });
mkdirSync(join(root, 'dist'), { recursive: true });
await build({
  entryPoints: [join(root, 'src', 'main.ts'), join(root, 'src', 'preload.ts')],
  outdir: join(root, 'dist'),
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node22',
  external: ['electron'],
  logLevel: 'info',
});
if (!dev) cpSync(uiOut, join(root, 'dist', 'ui'), { recursive: true });
// Window icon (also the source of the packaged application icons).
cpSync(join(root, 'build', 'icon.png'), join(root, 'dist', 'icon.png'));
// Language packs (T31): data files only, the TypeScript manifests stay out of the application.
cpSync(join(root, '..', '..', 'languages'), join(root, 'dist', 'languages'), {
  recursive: true,
  filter: (source) => !source.endsWith('.ts'),
});
