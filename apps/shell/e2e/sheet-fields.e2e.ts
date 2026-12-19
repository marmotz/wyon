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

test('searches the tags of the bible filter', async () => {
  const session = await launch();
  const { page } = session;
  try {
    await createProject(session, 'Filter');
    await page.getByTestId('nav-bible').click();
    await page.getByTestId('new-sheet').click();
    await chooseOption(page, 'create-type', 'character');
    await page.getByTestId('create-title').fill('Marie');
    await page.getByTestId('create-submit').click();
    await expect(page.getByTestId('sheet-editor')).toBeVisible();
    for (const tag of ['villain', 'hero']) {
      await page.getByTestId('tags').fill(tag);
      await page.getByTestId('tags').press('Enter');
      // the field adds to the tags it shows: the next one waits for this one
      await expect(page.locator('wyon-tags-input')).toContainText(tag);
    }
    await expect(page.getByTestId('dirty')).toHaveCount(0);

    await page.getByTestId('filter-panel').locator('summary').click();
    await page.getByTestId('filter-tags').click();
    const search = page.getByTestId('filter-tags-search');
    await expect(search).toBeFocused();
    await search.pressSequentially('vil');
    await expect(page.getByTestId('filter-tags-hero')).toHaveCount(0);
    await search.press('Enter');
    await expect(page.getByTestId('filter-tags-villain')).toHaveAttribute('aria-selected', 'true');
    await expect(search).toBeFocused();
    noErrors(session);
  } finally {
    await session.close();
  }
});

test('keeps the drop-downs of the bible filter inside their block', async () => {
  const session = await launch();
  const { page } = session;
  try {
    await createProject(session, 'Filter width');
    await page.getByTestId('nav-bible').click();
    await page.getByTestId('filter-panel').locator('summary').click();

    const panel = (await page.getByTestId('filter-panel').boundingBox())!;
    for (const id of ['filter-types', 'filter-status', 'filter-tags']) {
      const trigger = (await page.getByTestId(id).boundingBox())!;
      expect(trigger.x + trigger.width, id).toBeLessThanOrEqual(panel.x + panel.width);
    }
    noErrors(session);
  } finally {
    await session.close();
  }
});

test('does not clip the ring of the colour dot of a drop-down', async () => {
  const session = await launch();
  const { page } = session;
  try {
    await createProject(session, 'Dot');
    await page.getByTestId('nav-settings').click();
    const trigger = page.getByTestId('palette');
    const dot = trigger.locator('.color-dot');
    // the content of a trigger hides what overflows it, the ring of the dot is drawn 1px outside the dot
    const left = (await dot.boundingBox())!.x - (await dot.locator('xpath=..').boundingBox())!.x;
    expect(left).toBeGreaterThanOrEqual(1);
    noErrors(session);
  } finally {
    await session.close();
  }
});

test('lowers the text of a chip to the middle of its bubble', async () => {
  const session = await launch();
  const { page } = session;
  try {
    await createProject(session, 'Chip');
    await page.getByTestId('nav-bible').click();
    await page.getByTestId('new-sheet').click();
    await chooseOption(page, 'create-type', 'character');
    await page.getByTestId('create-title').fill('Marie');
    await page.getByTestId('create-submit').click();
    await chooseOption(page, 'status', 'todo');

    const chip = page.getByTestId('row-status').first();
    await expect(chip).toHaveCSS('padding-top', '2.5px');
    await expect(chip).toHaveCSS('padding-bottom', '0.5px');
    noErrors(session);
  } finally {
    await session.close();
  }
});
