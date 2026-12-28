import { expect, test } from '@playwright/test';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { emptyFolder, launch } from './support';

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
