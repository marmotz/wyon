import { expect, test } from '@playwright/test';
import { chooseOption, createProject, launch, noErrors } from './support';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

test('switches the interface language and saves it in the settings', async () => {
  const session = await launch();
  const { page } = session;
  try {
    await expect(page.getByTestId('nav')).toContainText('Projets');
    await page.getByTestId('nav-settings').click();
    await chooseOption(page, 'interface-language', 'en-GB');
    await expect(page.getByTestId('nav')).toContainText('Projects');
    await expect(page.getByTestId('nav')).not.toContainText('Projets');
    await expect
      .poll(() =>
        readFile(join(session.userData, 'settings.yaml'), 'utf8').catch(async (error: NodeJS.ErrnoException) => `${error.code}: ${(await readdir(session.userData)).join(', ')}`),
      )
      .toContain('en-GB');
    noErrors(session);
  } finally {
    await session.close();
  }
});

test('the interface cannot reach Node or Electron internals', async () => {
  const session = await launch();
  const { page } = session;
  try {
    const exposure = await page.evaluate(() => {
      const w = window as unknown as Record<string, unknown>;
      return {
        require: typeof w['require'],
        process: typeof w['process'],
        ipcRenderer: typeof w['ipcRenderer'],
        module: typeof w['module'],
        wyon: typeof w['wyon'],
        keys: Object.keys(w['wyon'] as object),
      };
    });
    expect(exposure).toMatchObject({ require: 'undefined', process: 'undefined', ipcRenderer: 'undefined', module: 'undefined', wyon: 'object' });
    expect(exposure.keys).toEqual(expect.arrayContaining(['openProject', 'createProject', 'listSheets', 'saveText', 'captureNote', 'getSettings']));
    for (const forbidden of ['invoke', 'send', 'ipcRenderer', 'on']) {
      expect(exposure.keys).not.toContain(forbidden);
    }
    noErrors(session);
  } finally {
    await session.close();
  }
});

test('the window cannot navigate away or open other windows', async () => {
  const session = await launch();
  const { page, app } = session;
  try {
    await expect(page.getByTestId('welcome')).toBeVisible(); // the route is set once the app has started
    const before = page.url();
    await page.evaluate(() => {
      window.location.href = 'https://example.com/';
    });
    await page.waitForTimeout(500);
    expect(page.url()).toBe(before);
    await page.evaluate(() => window.open('https://example.com/', '_blank'));
    await page.waitForTimeout(500);
    expect(app.windows()).toHaveLength(1);
  } finally {
    await session.close();
  }
});

test('the bundled language packs are available and the app loads from file:// without errors', async () => {
  const session = await launch();
  const { page } = session;
  try {
    await expect(page.getByTestId('welcome')).toBeVisible();
    expect(page.url()).toMatch(/^file:\/\/.*\/dist\/ui\/index\.html#\/welcome$/);
    await page.getByTestId('new-project').click();
    await page.getByTestId('new-language').click();
    const options = page.locator('[data-testid^="new-language-"]');
    await expect(options.first()).toBeVisible();
    const names = await options.allInnerTexts();
    await page.keyboard.press('Escape');
    expect(names).toEqual(expect.arrayContaining(['Français', 'English (British)', 'English (American)']));
    await page.getByTestId('create-dialog').click({ position: { x: 5, y: 5 } });
    await createProject(session, 'Roman');
    noErrors(session);
  } finally {
    await session.close();
  }
});

test('a reload (Ctrl+R) keeps the project and the screen the author was on', async () => {
  const session = await launch();
  const { page } = session;
  try {
    await createProject(session, 'Roman');
    // the page URL must stay a loadable file: a bare folder URL would fail here with ERR_FILE_NOT_FOUND
    await page.reload();
    await expect(page.getByTestId('project-home')).toBeVisible();
    noErrors(session);
  } finally {
    await session.close();
  }
});

test('gives the quick actions of the sidebar a tall target', async () => {
  const session = await launch();
  const { page } = session;
  try {
    for (const id of ['capture-button', 'palette-button']) {
      expect((await page.getByTestId(id).boundingBox())!.height).toBeGreaterThanOrEqual(58);
    }
    noErrors(session);
  } finally {
    await session.close();
  }
});

test('the application menu closes the window with Ctrl+Q, never Ctrl+W', async () => {
  const session = await launch();
  try {
    const bound = await session.app.evaluate(({ Menu }) => {
      const flatten = (items: Electron.MenuItem[]): Electron.MenuItem[] =>
        items.flatMap((item) => [item, ...(item.submenu ? flatten(item.submenu.items) : [])]);
      return flatten(Menu.getApplicationMenu()!.items)
        .filter((item) => item.accelerator)
        .map((item) => `${item.role}:${item.accelerator}`);
    });
    // Role entries report their default accelerator too: the window must be bound to Ctrl+Q and nothing to Ctrl+W.
    expect(bound).toContain('close:CmdOrCtrl+Q');
    expect(bound.filter((entry) => /^close:|\+W$/i.test(entry))).toEqual(['close:CmdOrCtrl+Q']);
    noErrors(session);
  } finally {
    await session.close();
  }
});

test('the page runs and reaches nothing but the files of the application', async () => {
  const session = await launch();
  const { page } = session;
  try {
    await expect(page.getByTestId('welcome')).toBeVisible();
    noErrors(session); // the policy refuses nothing the interface needs
    const refused = await page.evaluate(async () => {
      const directives: string[] = [];
      document.addEventListener('securitypolicyviolation', (event) => directives.push(event.effectiveDirective));
      const script = document.createElement('script');
      script.textContent = 'window.injected = true';
      document.body.append(script);
      await fetch('https://example.com/').catch(() => undefined);
      await new Promise((resolve) => setTimeout(resolve, 100));
      return { directives, ran: 'injected' in window };
    });
    expect(refused.ran).toBe(false);
    expect(refused.directives).toEqual(expect.arrayContaining(['script-src-elem', 'connect-src']));
  } finally {
    await session.close();
  }
});
