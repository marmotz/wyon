import { expect, test, type Locator } from '@playwright/test';
import { copyFile, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { createProject, emptyFolder, launch, noErrors, read, tree, type Session } from './support';

/** Temporary: records what the spell checker of the main process does, to read it in the CI log. */
async function trace(session: Session): Promise<() => Promise<void>> {
  await session.app.evaluate(({ session: electronSession, BrowserWindow }) => {
    const log: string[] = [];
    (globalThis as unknown as { spellLog: string[] }).spellLog = log;
    for (const name of ['download-begin', 'download-success', 'download-failure', 'initialized']) {
      electronSession.defaultSession.on(`spellcheck-dictionary-${name}` as 'spellcheck-dictionary-initialized', (_event, code) => log.push(`${name} ${code}`));
    }
    for (const window of BrowserWindow.getAllWindows()) window.on('focus', () => log.push('focus'));
    log.push(`focused at start: ${BrowserWindow.getFocusedWindow() !== null}`);
  });
  return async () => {
    const state = await session.app.evaluate(({ session: electronSession }) => ({
      log: (globalThis as unknown as { spellLog: string[] }).spellLog,
      languages: electronSession.defaultSession.getSpellCheckerLanguages(),
    }));
    console.log('spelling trace', process.platform, JSON.stringify(state));
  };
}

/** A project in English whose only text starts with a misspelled word, written by a first launch. */
async function writtenProject(): Promise<string> {
  const userData = await emptyFolder();
  const session = await launch({ userData });
  const report = await trace(session);
  const folder = await createProject(session, 'Spelling', 'en-GB');
  await session.page.getByTestId('nav-writing').click();
  await session.page.getByTestId('new-text').first().click();
  await expect(session.page.getByTestId('editor')).toHaveAttribute('data-loaded', 'true');
  // the dictionary of the language is downloaded once, then kept in the user data folder
  await expect.poll(() => tree(userData, 'Dictionaries').catch(() => []), { timeout: 30_000 }).toContain('Dictionaries/en-GB-10-2.bdic').finally(report);
  await session.close();
  const file = join(folder, (await tree(folder)).find((f) => /^textes\/.+\.md$/.test(f))!);
  await writeFile(file, `${(await readFile(file, 'utf8')).trimEnd()}\n\nmispeled words are here.\n`);
  return userData;
}

/** Opens that text, then waits for its first word to be flagged without typing anything. */
async function expectFlaggedOnOpening(session: Session): Promise<void> {
  const { page } = session;
  await page.getByTestId('recent-item').first().click();
  await page.getByTestId('nav-writing').click();
  await page.getByTestId('text-choice').first().click();
  await expect(page.getByTestId('editor')).toHaveAttribute('data-loaded', 'true');
  const word = page.getByTestId('editor').locator('.ProseMirror p').first();
  await expect(async () => {
    await page.keyboard.press('Escape');
    await word.click({ button: 'right', position: { x: 20, y: 10 } });
    await expect(page.getByTestId('correction-suggestion').filter({ hasText: /^misspelled$/ })).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 30_000 });
  noErrors(session);
}

test('a text is checked as soon as it is opened', async () => {
  test.skip(process.platform === 'darwin', 'macOS uses the system spell checker, with no dictionary to download');
  const session = await launch({ userData: await writtenProject() });
  try {
    await expectFlaggedOnOpening(session);
  } finally {
    await session.close();
  }
});

test('a text opened before the dictionary of its language is loaded gets checked when it arrives', async () => {
  test.skip(process.platform === 'darwin', 'macOS uses the system spell checker, with no dictionary to download');
  const userData = await writtenProject();
  const cached = join(userData, 'Dictionaries', 'en-GB-10-2.bdic');
  const kept = join(await emptyFolder(), 'en-GB.bdic');
  await copyFile(cached, kept);
  await rm(cached);
  const dictionary = await readFile(kept);
  // a slow network: the dictionary arrives well after the text
  const server = createServer((_request, response) => void setTimeout(() => response.end(dictionary), 6000));
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const session = await launch({ userData });
  try {
    await session.app.evaluate(
      ({ session: electronSession }, url) => electronSession.defaultSession.setSpellCheckerDictionaryDownloadURL(url),
      `http://127.0.0.1:${(server.address() as AddressInfo).port}/`,
    );
    server.on('request', (request) => console.log('spelling trace request', request.url));
    const report = await trace(session);
    await expectFlaggedOnOpening(session).finally(report);
  } finally {
    await session.close();
    server.close();
  }
});

test('the spell checker takes the interface language and the global words, then follows a change', async () => {
  const userData = await emptyFolder();
  await writeFile(join(userData, 'dictionary.txt'), 'Wyon\n');
  const session = await launch({ userData });
  const applied = () =>
    session.app.evaluate(async ({ session: electronSession }) => ({
      languages: electronSession.defaultSession.getSpellCheckerLanguages(),
      words: await electronSession.defaultSession.listWordsInSpellCheckerDictionary(),
    }));
  try {
    await expect.poll(applied).toEqual({ languages: ['fr'], words: ['Wyon'] });
    await session.page.evaluate(() => (window as unknown as { wyon: { updateSettings(patch: unknown): Promise<unknown> } }).wyon.updateSettings({ language: 'en-GB' }));
    await expect.poll(async () => (await applied()).languages).toEqual(['en-GB']);
    expect(session.errors).toEqual([]);
  } finally {
    await session.close();
  }
});

test('a right click corrects a misspelled word in the editor and in a simple field, and teaches it', async () => {
  const session = await launch();
  const { page } = session;
  const menu = page.getByTestId('correction-menu');
  /**
   * Types a text, then right clicks its first word, until that word is flagged: the dictionary loads late, and
   * Chromium does not flag the word the caret is still in (hence the trailing space).
   */
  const correct = async (field: Locator, text: string) =>
    expect(async () => {
      await field.click();
      await page.keyboard.press('ControlOrMeta+a');
      await page.keyboard.type(`${text} `, { delay: 20 });
      await page.waitForTimeout(500);
      await field.click({ button: 'right', position: { x: 20, y: 10 } });
      await expect(menu).toBeVisible({ timeout: 1000 });
    }).toPass({ timeout: 30_000 });
  try {
    const folder = await createProject(session, 'Spelling', 'en-GB');
    await page.getByTestId('nav-writing').click();
    await page.getByTestId('new-text').first().click();
    const editor = page.getByTestId('editor').locator('.ProseMirror');
    await expect(page.getByTestId('editor')).toHaveAttribute('data-loaded', 'true');
    const first = editor.locator('p').first();

    await correct(first, 'mispeled Brindemer');
    await expect(page.getByTestId('context-menu')).toHaveCount(0);
    await menu.getByTestId('correction-suggestion').filter({ hasText: /^misspelled$/ }).click();
    await expect(editor).toContainText('misspelled Brindemer');
    await expect(menu).toHaveCount(0);

    // elsewhere, the usual menu
    await first.click({ button: 'right', position: { x: 20, y: 10 } });
    await expect(page.getByTestId('context-menu')).toBeVisible();
    await expect(menu).toHaveCount(0);
    await page.keyboard.press('Escape');

    // a plain field: the title of the text
    const title = page.getByTestId('text-title');
    await correct(title, 'recieve');
    await menu.getByTestId('correction-suggestion').filter({ hasText: /^receive$/ }).click();
    await expect(title).toHaveValue('receive ');

    // the added word stops being flagged, and goes to the dictionary of the project
    await correct(title, 'Brindemer');
    await menu.getByTestId('correction-add-project').click();
    await expect.poll(() => read(folder, 'dictionary.txt').catch(() => '')).toBe('Brindemer\n');
    await expect(async () => {
      await title.click({ button: 'right', position: { x: 20, y: 10 } });
      await expect(menu).toHaveCount(0, { timeout: 500 });
    }).toPass({ timeout: 15_000 });

    // the shell gives the menu the CSS position of the pointer, even on a zoomed page
    await session.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.webContents.setZoomFactor(1.5));
    await correct(title, 'teh');
    await page.keyboard.press('Escape');
    const places = page.evaluate(
      () =>
        new Promise<[number, number][]>((resolve) => {
          const wyon = (window as unknown as { wyon: { onContextMenu(listener: (r: { x: number; y: number }) => void): () => void } }).wyon;
          let pointer: [number, number] = [0, 0];
          window.addEventListener('contextmenu', (event) => (pointer = [event.clientX, event.clientY]), { once: true });
          const stop = wyon.onContextMenu((request) => {
            stop();
            resolve([pointer, [request.x, request.y]]);
          });
        }),
    );
    await title.click({ button: 'right', position: { x: 20, y: 10 } });
    const [pointer, received] = await places;
    expect(Math.abs(received[0] - pointer[0])).toBeLessThan(2);
    expect(Math.abs(received[1] - pointer[1])).toBeLessThan(2);
    noErrors(session);
  } finally {
    await session.close();
  }
});
