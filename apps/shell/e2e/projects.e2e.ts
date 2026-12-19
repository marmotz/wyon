import { expect, test } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chooseFolder, chooseOption, createProject, emptyFolder, launch, noErrors, read, tree } from './support';

test('creates a project, captures a note that becomes a sheet, then links two sheets', async () => {
  const session = await launch();
  const { page } = session;
  try {
    await expect(page.getByTestId('welcome')).toBeVisible();
    const folder = await createProject(session, 'Mon roman');
    expect(await tree(folder)).toContain('wyon.yaml');
    expect(await read(folder, 'wyon.yaml')).toContain('Mon roman');

    // quick capture from anywhere: classified as a character sheet when it is saved
    await page.getByTestId('capture-button').click();
    await page.getByTestId('capture-area').fill('Marie\nLa capitaine du phare. Elle a les yeux verts.');
    await page.getByTestId('capture-kind-sheet').click();
    await chooseOption(page, 'create-type', 'character');
    await page.getByTestId('capture-done').click();
    await expect(page.getByTestId('capture-overlay')).toHaveCount(0);
    await expect(page.getByTestId('nav-inbox')).toHaveCount(0);
    await expect.poll(async () => (await tree(folder)).filter((f) => f.startsWith('fiches/')).length).toBe(1);
    // the sheet is written before the note it comes from is removed
    await expect.poll(async () => (await tree(folder)).filter((f) => f.startsWith('inbox/'))).toHaveLength(0);
    const sheets = (await tree(folder)).filter((f) => f.startsWith('fiches/'));
    const sheet = await read(folder, sheets[0]!);
    expect(sheet).toContain('type: character');
    expect(sheet).toContain('Marie');
    expect(sheet).toContain('Elle a les yeux verts.');

    // create a second sheet in the bible, then link it
    await page.getByTestId('nav-bible').click();
    await page.getByTestId('new-sheet').click();
    await chooseOption(page, 'create-type', 'place');
    await page.getByTestId('create-title').fill('Le phare');
    await page.getByTestId('create-submit').click();
    await expect(page.getByTestId('sheet-editor')).toBeVisible();
    const marieId = /id: (\S+)/.exec(sheet)![1]!;
    await chooseOption(page, 'link-target', marieId);
    await page.getByTestId('link-new-label').fill('gardienne');
    await page.getByTestId('link-add').click();
    await expect(page.getByTestId('link-row')).toHaveCount(1);
    await expect.poll(async () => (await tree(folder)).filter((f) => f.startsWith('fiches/')).length).toBe(2);
    const all = await Promise.all((await tree(folder)).filter((f) => f.startsWith('fiches/')).map((f) => read(folder, f)));
    const lighthouse = all.find((s) => s.includes('Le phare'))!;
    const marie = all.find((s) => s.includes('type: character'))!;
    expect(lighthouse).toContain('gardienne');
    // links are written on both sides (T16)
    expect(marie).toMatch(/links:/);
    noErrors(session);
  } finally {
    await session.close();
  }
});

test('a cancelled folder dialog changes nothing, an opened project is remembered', async () => {
  const session = await launch();
  const { page } = session;
  try {
    await session.app.evaluate(({ dialog }) => {
      dialog.showOpenDialog = async () => ({ canceled: true, filePaths: [] });
    });
    await page.getByTestId('open-project').click();
    await expect(page.getByTestId('welcome')).toBeVisible();
    await expect(page.getByTestId('project-home')).toHaveCount(0);

    const folder = await emptyFolder();
    await chooseFolder(session.app, folder);
    await page.getByTestId('new-project').click();
    await page.getByTestId('new-title').fill('Autre');
    await page.getByTestId('create-project').click();
    await expect(page.getByTestId('project-home')).toBeVisible();
    await page.getByTestId('nav-welcome').click();
    await expect(page.getByTestId('recent-item')).toContainText('Autre');
    noErrors(session);
  } finally {
    await session.close();
  }
});

test('adds a coloured status on the project home and saves it in the project', async () => {
  const session = await launch();
  const { page } = session;
  try {
    const folder = await createProject(session, 'Mon roman');
    // the project settings are folded on the home until their title is clicked
    await page.getByTestId('home-settings-toggle').click();
    await expect(page.getByTestId('status-row')).toHaveCount(2);
    await page.getByTestId('status-add').click();
    await page.getByTestId('status-id').nth(2).fill('relecture');
    await page.getByTestId('status-color').nth(2).click();
    await page.getByTestId('status-color-purple').click();
    await expect.poll(async () => read(folder, 'wyon.yaml')).toMatch(/id: relecture[\s\S]*color: purple/);
    await expect(page.getByTestId('status-id').nth(2)).toHaveJSProperty('readOnly', true);
    noErrors(session);
  } finally {
    await session.close();
  }
});

test('creating inside an existing project offers to open it instead', async () => {
  const session = await launch();
  const { page } = session;
  try {
    const folder = await createProject(session, 'Mon roman');
    const inside = join(folder, 'brouillons', 'ancien');
    await mkdir(inside, { recursive: true });
    await page.getByTestId('nav-welcome').click();
    await chooseFolder(session.app, inside);
    await page.getByTestId('new-project').click();
    await page.getByTestId('new-title').fill('Autre');
    await page.getByTestId('create-project').click();
    await expect(page.getByTestId('existing-message')).toContainText(folder);
    expect(await tree(inside)).toEqual([]);
    await page.getByTestId('existing-open').click();
    await expect(page.getByTestId('project-home')).toBeVisible();
    noErrors(session);
  } finally {
    await session.close();
  }
});
