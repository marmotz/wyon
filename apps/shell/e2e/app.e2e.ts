import { _electron as electron, expect, test, type ElectronApplication } from '@playwright/test';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

async function project(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'wyon-e2e-'));
  await mkdir(join(dir, 'fiches'));
  await writeFile(join(dir, 'fiches', 'marie.md'), '---\nid: marie\nlinks: [{to: paul, label: sister of}]\n---\nMarie.\n');
  await writeFile(join(dir, 'fiches', 'paul.md'), '---\nid: paul\nlinks: []\n---\nPaul.\n');
  await writeFile(join(dir, 'fiches', 'broken.md'), 'no front matter here');
  return dir;
}

async function launch(): Promise<ElectronApplication> {
  return electron.launch({ args: ['.'], cwd: join(__dirname, '..') });
}

test('opens a project through the real shell and shows the consistency report', async () => {
  const folder = await project();
  const app = await launch();
  try {
    // Stand in for the author choosing a folder in the native dialog.
    await app.evaluate(({ dialog }, chosen) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [chosen] });
    }, folder);
    const page = await app.firstWindow();
    await expect(page.getByTestId('open')).toBeEnabled();
    await expect(page.getByTestId('no-shell')).toHaveCount(0);
    await page.getByTestId('open').click();
    await expect(page.getByTestId('folder')).toHaveText(folder);
    await expect(page.getByTestId('sheets')).toContainText('2 sheets');
    await expect(page.getByTestId('issues')).toContainText('missing-reverse: marie to paul');
    await expect(page.getByTestId('unreadable')).toContainText('fiches/broken.md: no readable front matter');
  } finally {
    await app.close();
  }
});

test('a cancelled dialog changes nothing', async () => {
  const app = await launch();
  try {
    await app.evaluate(({ dialog }) => {
      dialog.showOpenDialog = async () => ({ canceled: true, filePaths: [] });
    });
    const page = await app.firstWindow();
    await page.getByTestId('open').click();
    await expect(page.getByTestId('report')).toHaveCount(0);
  } finally {
    await app.close();
  }
});

test('the interface cannot reach Node or Electron internals', async () => {
  const app = await launch();
  try {
    const page = await app.firstWindow();
    const exposure = await page.evaluate(() => ({
      require: typeof (window as unknown as { require?: unknown }).require,
      process: typeof (window as unknown as { process?: unknown }).process,
      ipcRenderer: typeof (window as unknown as { ipcRenderer?: unknown }).ipcRenderer,
      wyonKeys: Object.keys((window as unknown as { wyon: object }).wyon),
    }));
    expect({ ...exposure, wyonKeys: undefined }).toEqual({ require: 'undefined', process: 'undefined', ipcRenderer: 'undefined', wyonKeys: undefined });
    // Only the narrow, typed contract of WyonApi is exposed: no generic channel, no `invoke`, no `send`.
    expect(exposure.wyonKeys).toEqual(expect.arrayContaining(['openProject', 'createProject', 'closeProject', 'listSheets', 'saveText', 'captureNote']));
    expect(exposure.wyonKeys).not.toEqual(expect.arrayContaining(['invoke', 'send', 'ipcRenderer']));
  } finally {
    await app.close();
  }
});

test('the window cannot navigate away or open other windows', async () => {
  const app = await launch();
  try {
    const page = await app.firstWindow();
    const before = page.url();
    await page.evaluate(() => {
      window.location.href = 'https://example.com/';
    });
    await page.waitForTimeout(500);
    expect(page.url()).toBe(before);
    await page.evaluate(() => window.open('https://example.com/', '_blank'));
    await page.waitForTimeout(500);
    expect(app.windows()).toHaveLength(1);
  } finally {
    await app.close();
  }
});
