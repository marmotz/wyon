import { expect, test } from '@playwright/test';
import { chooseSaveFile, createProject, launch, noErrors, read, tree } from './support';
import { join } from 'node:path';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';

const texts = async (folder: string): Promise<string[]> => (await tree(folder)).filter((f) => /^textes\/[^/]+\.md$/.test(f));

test('writes a text with French typography and finds it on disk as Markdown', async () => {
  const session = await launch();
  const { page } = session;
  try {
    const folder = await createProject(session, 'Roman', 'fr');
    await page.getByTestId('nav-writing').click();
    await page.getByTestId('new-text').first().click();
    // the editor takes the focus once loaded: a title typed earlier would land in the body
    await expect(page.getByTestId('editor')).toHaveAttribute('data-loaded', 'true');
    await page.getByTestId('text-title').fill('Chapitre un');
    await page.getByTestId('text-title').press('Enter');
    await expect(page.getByTestId('editor')).toHaveAttribute('data-loaded', 'true');
    const editor = page.getByTestId('editor').locator('.ProseMirror');
    await editor.click();
    await page.keyboard.type('Il dit "Viens" et sourit...');
    await page.keyboard.press('Enter');
    await page.keyboard.type("Où vas-tu? C'est loin.");
    await expect(page.getByTestId('save-state')).toHaveText('Enregistré');
    await expect(page.getByTestId('word-count')).toContainText('9');

    const files = await texts(folder);
    expect(files).toHaveLength(1);
    const markdown = await read(folder, files[0]!);
    expect(markdown).toMatch(/^---\n[\s\S]*title: Chapitre un[\s\S]*---\n/);
    // guillemets with non-breaking spaces, real ellipsis, non-breaking space before "?", typographic apostrophe
    expect(markdown).toContain('Il dit « Viens » et sourit…');
    expect(markdown).toContain('Où vas-tu ? C’est loin.');
    // two paragraphs, plain Markdown
    expect(markdown).toMatch(/sourit…\n\nOù vas-tu/);
    expect(markdown).not.toContain('<');
    noErrors(session);
  } finally {
    await session.close();
  }
});

test('reorders the plan and the order is written to plan.yaml', async () => {
  const session = await launch();
  const { page } = session;
  try {
    const folder = await createProject(session, 'Roman');
    await page.getByTestId('nav-structure').click();
    // a new text starts outside the plan: put it in
    for (const count of [1, 2]) {
      await page.getByTestId('new-text').click();
      await page.getByTestId('unplaced-place').click();
      await expect(page.getByTestId('tree-row')).toHaveCount(count);
    }
    const titles = async (): Promise<string[]> => page.getByTestId('tree-row').locator('.title').allInnerTexts();
    // rename through the details panel
    const rename = async (index: number, title: string): Promise<void> => {
      const row = page.getByTestId('tree-row').nth(index);
      await row.click();
      await expect(row).toHaveAttribute('aria-selected', 'true');
      const input = page.getByTestId('detail-title');
      await input.fill(title);
      await input.press('Enter');
      await expect(row.locator('.title')).toHaveText(title);
    };
    await rename(0, 'Premier');
    await rename(1, 'Second');
    await expect.poll(titles).toEqual(['Premier', 'Second']);

    // keyboard twin of drag and drop: Alt+ArrowUp moves the selected node up
    await page.getByTestId('tree-row').nth(1).click();
    await page.getByTestId('tree-row').nth(1).press('Alt+ArrowUp');
    await expect.poll(titles).toEqual(['Second', 'Premier']);
    const plan = await read(folder, 'plan.yaml');
    const files = await texts(folder);
    expect(files).toHaveLength(2);
    // the plan lists the two texts by id, in the new order
    const ids = await Promise.all(files.map(async (f) => ({ id: /id: (\S+)/.exec(await read(folder, f))![1]!, title: /title: (.+)/.exec(await read(folder, f))![1]! })));
    const second = ids.find((t) => t.title === 'Second')!.id;
    const first = ids.find((t) => t.title === 'Premier')!.id;
    expect(plan.indexOf(second)).toBeGreaterThan(-1);
    expect(plan.indexOf(second)).toBeLessThan(plan.indexOf(first));
    noErrors(session);
  } finally {
    await session.close();
  }
});

test('exports the selected texts as Markdown to the file the author chose', async () => {
  const session = await launch();
  const { page } = session;
  try {
    await createProject(session, 'Roman');
    await page.getByTestId('nav-writing').click();
    await page.getByTestId('new-text').first().click();
    await page.getByTestId('text-title').fill('Prologue');
    await page.getByTestId('text-title').press('Enter');
    await expect(page.getByTestId('editor')).toHaveAttribute('data-loaded', 'true');
    await page.getByTestId('editor').locator('.ProseMirror').click();
    await page.keyboard.type('Il était une fois.');
    await expect(page.getByTestId('save-state')).toHaveText('Enregistré');

    const out = join(await mkdtemp(join(tmpdir(), 'wyon-e2e-export-')), 'roman.md');
    await chooseSaveFile(session.app, out);
    // only the texts of the plan are exported
    await page.getByTestId('nav-structure').click();
    await page.getByTestId('unplaced-place').click();
    await expect(page.getByTestId('tree-row')).toHaveCount(1);
    await page.getByTestId('nav-export').click();
    await page.getByTestId('format-markdown').click();
    await page.getByTestId('export-run').click();
    await expect(page.getByTestId('export-done')).toBeVisible();
    const markdown = await read(join(out, '..'), 'roman.md');
    expect(markdown).toContain('Prologue');
    expect(markdown).toContain('Il était une fois.');

    // a cancelled dialog writes nothing and says so
    await chooseSaveFile(session.app, null);
    await page.getByTestId('export-run').click();
    await expect(page.getByTestId('export-cancelled')).toBeVisible();
    noErrors(session);
  } finally {
    await session.close();
  }
});

test('drags a text out of the plan and back into a section', async () => {
  const session = await launch();
  const { page } = session;
  try {
    await createProject(session, 'Roman', 'fr');
    await page.getByTestId('nav-structure').click();
    await page.getByTestId('new-text').click();
    await page.getByTestId('unplaced-place').click();
    await expect(page.getByTestId('tree-row')).toHaveCount(1);
    await page.getByTestId('new-section').click();
    await expect(page.getByTestId('tree-row')).toHaveCount(2);
    const text = page.getByTestId('tree-row').filter({ hasNot: page.getByTestId('fold') });
    const section = page.getByTestId('tree-row').filter({ has: page.getByTestId('fold') });

    await text.dragTo(page.getByTestId('unplaced-drop'));
    await expect(page.getByTestId('tree-row')).toHaveCount(1);
    await expect(page.getByTestId('unplaced-row')).toHaveCount(1);

    await page.getByTestId('unplaced-row').dragTo(section);
    await expect(page.getByTestId('unplaced-row')).toHaveCount(0);
    await expect(page.getByTestId('tree-row').nth(1)).toHaveAttribute('aria-level', '2');
    noErrors(session);
  } finally {
    await session.close();
  }
});

test('applies the size and line spacing typed in the appearance panel to the text', async () => {
  const session = await launch();
  const { page } = session;
  try {
    await createProject(session, 'Roman', 'fr');
    await page.getByTestId('nav-writing').click();
    await page.getByTestId('new-text').first().click();
    await expect(page.getByTestId('editor')).toHaveAttribute('data-loaded', 'true');
    await page.getByTestId('appearance-toggle').click();
    const editor = page.getByTestId('editor').locator('.ProseMirror');
    await page.getByTestId('pref-size-value').fill('24');
    await page.getByTestId('pref-size-value').press('Tab');
    await expect(editor).toHaveCSS('font-size', '24px');
    await page.getByTestId('pref-line-value').fill('2');
    await page.getByTestId('pref-line-value').press('Tab');
    await expect(editor).toHaveCSS('line-height', '48px');
    if (process.env['WYON_E2E_SHOTS']) await page.screenshot({ path: join(process.env['WYON_E2E_SHOTS'], 'appearance.png') });
    noErrors(session);
  } finally {
    await session.close();
  }
});
