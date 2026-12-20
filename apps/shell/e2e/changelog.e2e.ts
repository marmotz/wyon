import { expect, test } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { CHANGELOG } from '../../ui/src/app/changelog/journal.generated';
import { launch, noErrors, type Session } from './support';

const settingsOf = (session: Session): Promise<string> => readFile(join(session.userData, 'settings.yaml'), 'utf8').catch(() => '');

test('the changelog page is reachable and the automatic opening can be turned off', async () => {
  const session = await launch();
  const { page } = session;
  try {
    await expect(page.getByTestId('welcome')).toBeVisible();
    await page.getByTestId('nav-settings').click();
    await page.getByTestId('show-changelog').click();
    await expect.poll(() => settingsOf(session)).toContain('showChangelog: false');
    await page.getByTestId('changelog-link').click();
    await expect(page.getByTestId('changelog')).toBeVisible();
    await expect(page.getByTestId('changelog-version')).toHaveCount(CHANGELOG.length);
    noErrors(session);
  } finally {
    await session.close();
  }
});

test('the changelog opens once after an update', async () => {
  test.skip(CHANGELOG.length === 0, 'no release yet');
  const first = await launch();
  await expect.poll(() => settingsOf(first)).toContain(`changelogSeen: ${CHANGELOG[0]?.version}`);
  await first.close();
  const file = join(first.userData, 'settings.yaml');
  await writeFile(file, (await readFile(file, 'utf8')).replace(/changelogSeen: .*/, 'changelogSeen: 0.0.0'));
  const second = await launch({ userData: first.userData });
  try {
    await expect(second.page.getByTestId('changelog')).toBeVisible();
    await expect.poll(() => settingsOf(second)).toContain(`changelogSeen: ${CHANGELOG[0]?.version}`);
    noErrors(second);
  } finally {
    await second.close();
  }
});
