import { test } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { createProject, launch } from './support';

/**
 * Takes a screenshot of every main screen of a populated project, to review the layout by eye.
 * Only runs when WYON_E2E_SHOTS names an output folder, e.g. `WYON_E2E_SHOTS=/tmp/shots npm run e2e`.
 */
const out = process.env['WYON_E2E_SHOTS'];

test.skip(out === undefined, 'set WYON_E2E_SHOTS to take screenshots');

const SCREENS = ['home', 'inbox', 'bible', 'bible/map', 'structure', 'writing', 'progress', 'feedback', 'export', 'typography', 'consistency', 'versions', 'settings'];

test('screenshots of the main screens', async () => {
  const dir = out!;
  await mkdir(dir, { recursive: true });
  const session = await launch();
  const { page } = session;
  try {
    await page.screenshot({ path: join(dir, 'welcome.png') });
    await createProject(session, 'Le phare', 'fr');
    await page.evaluate(async () => {
      const api = (window as unknown as { wyon: Record<string, (...a: unknown[]) => Promise<any>> }).wyon;
      const marie = await api['createSheet']!({ type: 'character', title: 'Marie', body: 'La gardienne du phare.' });
      const phare = await api['createSheet']!({ type: 'place', title: 'Le phare', body: 'Une tour blanche.' });
      const paul = await api['createSheet']!({ type: 'character', title: 'Paul' });
      await api['linkSheets']!(marie.id, phare.id, { aToB: 'gardienne de' });
      await api['linkSheets']!(marie.id, paul.id, { aToB: 'soeur de' });
      const part = await api['createSection']!({ title: 'Partie 1', parentId: null });
      const one = await api['createText']!({ parentId: part.id });
      await api['updateText']!(one.id, { title: 'La tempête', date: '2024-03-01' });
      await api['saveText']!(one.id, 'Il dit « Viens » et sourit…\n\nLe vent se leva sur le phare.');
      const two = await api['createText']!({ parentId: part.id });
      await api['updateText']!(two.id, { title: 'Le matin', date: '2024-03-02' });
      await api['captureNote']!('Idée : un naufrage au chapitre 3.');
      await api['captureNote']!('Marie a peur de la mer ?');
    });
    // reopen the project so every screen loads the seeded content
    await page.evaluate(() => (window.location.hash = '#/welcome'));
    await page.getByTestId('recent-item').click();
    await page.getByTestId('project-home').waitFor();
    for (const screen of SCREENS) {
      await page.evaluate((s) => (window.location.hash = `#/${s}`), screen);
      await page.waitForTimeout(500);
      await page.screenshot({ path: join(dir, `${screen.replace('/', '-')}.png`) });
    }
    await page.evaluate(() => (window.location.hash = '#/writing'));
    await page.getByTestId('text-choice').first().waitFor();
    await page.getByTestId('text-choice').first().click();
    await page.waitForTimeout(500);
    await page.screenshot({ path: join(dir, 'writing-open.png') });
  } finally {
    await session.close();
  }
});
