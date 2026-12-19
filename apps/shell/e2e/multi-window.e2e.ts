import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chooseFolder, createProject, launch, noErrors, type Session } from './support';

/** A project folder created by a throw-away launch, ready to be opened later from the launch under test. */
async function makeProject(title: string): Promise<string> {
  const session = await launch();
  try {
    return await createProject(session, title);
  } finally {
    await session.close();
  }
}

/** Asks to open a folder from a window that already has a project: the welcome screen is one click away. */
async function openFolder(session: Session, page: Page, folder: string): Promise<void> {
  await chooseFolder(session.app, folder);
  await page.getByTestId('nav-welcome').click();
  await page.getByTestId('open-project').click();
}

/** Opens a folder from `page` and waits for the window that shows it. */
async function openInNewWindow(session: Session, page: Page, folder: string, title: string): Promise<Page> {
  const created = session.app.waitForEvent('window');
  await openFolder(session, page, folder);
  return waitForProjectWindow(await created, title);
}

async function waitForProjectWindow(page: Page, title: string): Promise<Page> {
  await page.waitForSelector('wyon-shell');
  await expect(page.getByTestId('project-home').locator('h1')).toHaveText(title);
  return page;
}

test('opens a second project in a new window, brings an open one to the front, remembers the choice and quits with the last window', async () => {
  const folderB = await makeProject('Projet B');
  const folderC = await makeProject('Projet C');
  const session = await launch();
  const first = session.page;
  try {
    // the first project is opened directly: the window has none yet
    const folderA = await createProject(session, 'Projet A');
    await expect(first.getByTestId('open-in-window')).toHaveCount(0);

    // a second project from a window that already has one: the question is asked, the answer is "new window"
    await openFolder(session, first, folderB);
    await expect(first.getByTestId('open-in-window')).toBeVisible();
    await expect(first.getByTestId('open-in-window-project')).toContainText('Projet B');
    const created = session.app.waitForEvent('window');
    await first.getByTestId('open-in-window-new').click();
    const second = await waitForProjectWindow(await created, 'Projet B');
    expect(session.app.windows()).toHaveLength(2);
    await expect.poll(() => session.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map((w) => w.getTitle()).sort())).toEqual(['Projet A - WYON', 'Projet B - WYON']);

    // the first window kept its own project
    await first.getByTestId('nav-welcome').click();
    await expect(first.getByTestId('open-in-window')).toHaveCount(0);

    // opening the first project again from the second window: no question, no new window, the second keeps its project
    await first.evaluate(() => (document.title = 'wyon-first'));
    await second.evaluate(() => (document.title = 'wyon-second'));
    // a headless display has no real focus to observe: record which window the application asks to focus
    await session.app.evaluate(({ BrowserWindow }) => {
      const spy = globalThis as unknown as { focused: string[] };
      spy.focused = [];
      const original = BrowserWindow.prototype.focus;
      BrowserWindow.prototype.focus = function (this: Electron.BrowserWindow) {
        spy.focused.push(this.webContents.getTitle());
        original.call(this);
      };
    });
    await openFolder(session, second, folderA);
    await expect(second.getByTestId('open-in-window')).toHaveCount(0);
    await expect.poll(() => session.app.evaluate(() => (globalThis as unknown as { focused: string[] }).focused)).toEqual(['wyon-first']);
    await expect(first.getByTestId('open-in-window')).toHaveCount(0);
    expect(session.app.windows()).toHaveLength(2);

    // "do not ask again": the choice is applied from then on, and the setting shows it
    await openFolder(session, first, folderC);
    await expect(first.getByTestId('open-in-window')).toBeVisible();
    await first.getByTestId('open-in-window-remember').check();
    const createdThird = session.app.waitForEvent('window');
    await first.getByTestId('open-in-window-new').click();
    const third = await waitForProjectWindow(await createdThird, 'Projet C');
    expect(session.app.windows()).toHaveLength(3);

    await third.getByTestId('nav-settings').click();
    await expect(third.getByTestId('open-target')).toHaveAttribute('data-value', 'new-window');
    await expect.poll(() => readFile(join(session.userData, 'settings.yaml'), 'utf8')).toContain('new-window');

    const folderD = await makeProject('Projet D');
    await openInNewWindow(session, second, folderD, 'Projet D');
    await expect(second.getByTestId('open-in-window')).toHaveCount(0);
    expect(session.app.windows()).toHaveLength(4);
    noErrors(session);

    // closing every window quits the application (on macOS it stays alive without a window)
    if (process.platform !== 'darwin') {
      const exited = new Promise<void>((resolve) => session.app.process().once('exit', () => resolve()));
      await Promise.all(session.app.windows().map((page) => page.close()));
      await exited;
    }
  } finally {
    await session.close().catch(() => undefined);
  }
});
