import { _electron as electron, expect, type ElectronApplication, type Page } from '@playwright/test';
import { mkdtemp, readdir, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export interface Session {
  readonly app: ElectronApplication;
  readonly page: Page;
  /** Console errors and uncaught page errors seen so far. */
  readonly errors: string[];
  /** Folder of the user data of this launch (settings, recent projects). */
  readonly userData: string;
  close(): Promise<void>;
}

/**
 * Starts the built application. Headless by default on Linux (no display needed, the `headless` ozone backend
 * is a Linux-only switch); set WYON_E2E_HEADED=1 to watch. Other platforms always open a real window.
 * Each launch gets its own user data folder so settings and recent projects never leak between tests,
 * unless `userData` names an existing one (to relaunch with what the previous launch remembered).
 */
export async function launch(options: { userData?: string } = {}): Promise<Session> {
  const reused = options.userData !== undefined;
  const userData = options.userData ?? (await mkdtemp(join(tmpdir(), 'wyon-e2e-data-')));
  const headless =
    process.env['WYON_E2E_HEADED'] || process.platform !== 'linux'
      ? []
      : ['--ozone-platform=headless', '--ozone-override-screen-size=1920,1080'];
  const app = await electron.launch({ args: [...headless, `--user-data-dir=${userData}`, '.'], cwd: join(__dirname, '..') });
  const page = await app.firstWindow();
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  // The headless platform has a 1x1 screen (the restored window would be shrunk to it): the flag above gives it a real one.
  // The window still opens at 1x1 on a first launch: give it the size of the real one.
  // A relaunch on an existing user data folder keeps the geometry the application restored.
  if (!reused) await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setSize(1280, 800));
  await page.waitForSelector('wyon-shell');
  return { app, page, errors, userData, close: () => app.close() };
}

/** Stands in for the native folder dialog: the author "chooses" this folder. */
export async function chooseFolder(app: ElectronApplication, folder: string): Promise<void> {
  await app.evaluate(({ dialog }, chosen) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [chosen] });
  }, folder);
}

/** Stands in for the native "save as" dialog. */
export async function chooseSaveFile(app: ElectronApplication, file: string | null): Promise<void> {
  await app.evaluate(({ dialog }, chosen) => {
    dialog.showSaveDialog = async () => (chosen === null ? { canceled: true, filePath: '' } : { canceled: false, filePath: chosen });
  }, file);
}

export async function emptyFolder(): Promise<string> {
  return mkdtemp(join(tmpdir(), 'wyon-e2e-project-'));
}

/** Creates a project through the welcome screen and waits for the home screen. */
export async function createProject(session: Session, title: string, language = 'fr'): Promise<string> {
  const folder = await emptyFolder();
  await chooseFolder(session.app, folder);
  const { page } = session;
  await page.getByTestId('new-project').click();
  await page.getByTestId('new-title').fill(title);
  await chooseOption(page, 'new-language', language);
  await page.getByTestId('create-project').click();
  await expect(page.getByTestId('project-home')).toBeVisible();
  return folder;
}

/** Every file under a folder, relative, sorted. */
export async function tree(folder: string, sub = ''): Promise<string[]> {
  const entries = await readdir(join(folder, sub), { withFileTypes: true });
  const out: string[] = [];
  for (const entry of entries) {
    const rel = sub === '' ? entry.name : `${sub}/${entry.name}`;
    if (entry.isDirectory()) out.push(...(await tree(folder, rel)));
    else out.push(rel);
  }
  return out.sort();
}

export async function read(folder: string, file: string): Promise<string> {
  return readFile(join(folder, file), 'utf8');
}

export function noErrors(session: Session): void {
  expect(session.errors).toEqual([]);
}

/** Opens the drop-down with that test id and clicks the option with that id (`<testId>-<id>`). */
export async function chooseOption(page: Page, testId: string, id: string): Promise<void> {
  await page.getByTestId(testId).click();
  await page.getByTestId(`${testId}-${id}`).click();
}
