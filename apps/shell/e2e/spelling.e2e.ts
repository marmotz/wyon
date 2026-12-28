import { expect, test, type Locator } from '@playwright/test';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createProject, emptyFolder, launch, noErrors, read } from './support';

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
   * Chromium only checks what is typed (not the word the caret is still in, hence the trailing space).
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
