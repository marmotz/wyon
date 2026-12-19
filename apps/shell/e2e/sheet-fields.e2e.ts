import { expect, test } from '@playwright/test';
import { chooseOption, createProject, launch, noErrors } from './support';

test('does not move the date of a sheet field when it gets the focus', async () => {
  const session = await launch();
  const { page } = session;
  try {
    await createProject(session, 'Focus');
    await page.getByTestId('nav-bible').click();
    await page.getByTestId('new-sheet').click();
    await chooseOption(page, 'create-type', 'character');
    await page.getByTestId('create-title').fill('Marie');
    await page.getByTestId('create-submit').click();

    const date = page.getByTestId('field-birthDate').locator('input[type="text"]');
    await expect(date).toHaveCSS('padding-left', '0px');
    await date.click();
    await expect(date).toBeFocused();
    await expect(date).toHaveCSS('padding-left', '0px');
    noErrors(session);
  } finally {
    await session.close();
  }
});

test('keeps the drop-down of a sheet field bare when it has the focus', async () => {
  const session = await launch();
  const { page } = session;
  try {
    await createProject(session, 'Focus');
    await page.getByTestId('nav-bible').click();
    await page.getByTestId('new-sheet').click();
    await chooseOption(page, 'create-type', 'character');
    await page.getByTestId('create-title').fill('Marie');
    await page.getByTestId('create-submit').click();

    const type = page.getByTestId('type');
    await type.click();
    await page.keyboard.press('Escape');
    await expect(type).toBeFocused();
    await expect(type).toHaveAttribute('aria-expanded', 'false');
    await expect(type).toHaveCSS('box-shadow', 'none');
    await expect(type).toHaveCSS('border-top-color', 'rgba(0, 0, 0, 0)');
    noErrors(session);
  } finally {
    await session.close();
  }
});

test('offers the tags of the other sheets in a list of the application', async () => {
  const session = await launch();
  const { page } = session;
  try {
    await createProject(session, 'Tags');
    await page.getByTestId('nav-bible').click();
    for (const title of ['Marie', 'Paul']) {
      await page.getByTestId('new-sheet').click();
      await chooseOption(page, 'create-type', 'character');
      await page.getByTestId('create-title').fill(title);
      await page.getByTestId('create-submit').click();
      await expect(page.getByTestId('sheet-editor')).toBeVisible();
      if (title === 'Marie') {
        await page.getByTestId('tags').fill('villain');
        await page.getByTestId('tags').press('Enter');
        await expect(page.getByTestId('dirty')).toHaveCount(0);
      }
    }
    await page.getByTestId('tags').click();
    await page.getByTestId('suggestion').click();
    await expect(page.getByTestId('tag-chip')).toContainText('villain');
    await expect(page.getByTestId('suggestion')).toHaveCount(0);
    noErrors(session);
  } finally {
    await session.close();
  }
});
