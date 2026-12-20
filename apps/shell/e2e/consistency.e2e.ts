import { expect, test } from '@playwright/test';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createProject, launch, noErrors } from './support';

test('repairs hand-made problems from the home page, keeping the popups on screen', async () => {
  const session = await launch();
  const { page } = session;
  try {
    const folder = await createProject(session, 'Erreurs', 'fr');
    await mkdir(join(folder, 'fiches'), { recursive: true });
    await writeFile(join(folder, 'fiches/a.md'), '---\nid: twin\ntype: idea\ntitle: Marie\n---\n');
    await writeFile(join(folder, 'fiches/b.md'), '---\nid: twin\ntype: idea\ntitle: Paul\nlinks:\n  - to: ghost\n---\n');
    await page.getByTestId('recheck').click();
    // The links of the second holder of an identifier are only checked once it has its own.
    await expect(page.getByTestId('problem')).toHaveCount(1);

    await page.getByTestId('problem-fix').first().click();
    for (const choice of await page.getByTestId('fix-choice').all()) await expect(choice).toBeInViewport({ ratio: 1 });
    await page.getByTestId('fix-choice').first().click();
    await expect(page.getByTestId('problem')).toContainText('ghost');

    await page.getByTestId('problem-fix').first().click();
    await expect(page.getByTestId('fix-confirm')).toBeInViewport({ ratio: 1 });
    await page.keyboard.press('Escape');

    await page.getByTestId('repair').click();
    await expect(page.getByTestId('planned-fix')).toHaveCount(1);
    await expect(page.getByTestId('repair-apply')).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: test.info().outputPath('repair-plan.png') });
    await page.getByTestId('repair-apply').click();
    await expect(page.getByTestId('all-clear')).toBeVisible();
    expect(await readFile(join(folder, 'fiches/b.md'), 'utf8')).not.toContain('ghost');
    noErrors(session);
  } finally {
    await session.close();
  }
});
