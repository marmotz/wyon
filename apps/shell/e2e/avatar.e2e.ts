import { expect, test } from '@playwright/test';
import { createProject, launch, noErrors, read, tree } from './support';

test('picks an avatar color on a sheet, sees it in the bible list and finds it in the sheet file', async () => {
  const session = await launch();
  const { page } = session;
  try {
    const folder = await createProject(session, 'Mon roman');
    await page.getByTestId('nav-bible').click();
    await page.getByTestId('new-sheet').click();
    await page.getByTestId('create-type').click();
    await page.getByTestId('create-type-character').click();
    await page.getByTestId('create-title').fill('Marie');
    await page.getByTestId('create-submit').click();
    await expect(page.getByTestId('sheet-editor')).toBeVisible();

    // second arc color: #1c7ed6
    await page.getByTestId('avatar-color').getByTestId('choice-trigger').click();
    await page.getByTestId('avatar-color').locator('[data-testid="choice-option"][data-value="#1c7ed6"]').click();
    await expect(page.getByTestId('avatar-color').getByTestId('choice-trigger')).toHaveAttribute('data-value', '#1c7ed6');
    await expect(page.getByTestId('sheet-row').getByTestId('avatar-initial')).toHaveCSS('background-color', 'rgb(28, 126, 214)');
    await expect(page.getByTestId('dirty')).toHaveCount(0);

    await expect
      .poll(async () => {
        const files = (await tree(folder)).filter((f) => f.startsWith('fiches/'));
        return files.length === 1 ? await read(folder, files[0]!) : '';
      })
      .toContain('#1c7ed6');

    // resetting it brings the default avatar back
    await page.getByTestId('avatar-remove').click();
    await expect(page.getByTestId('sheet-row').getByTestId('avatar-initial')).not.toHaveCSS('background-color', 'rgb(28, 126, 214)');
    noErrors(session);
  } finally {
    await session.close();
  }
});
