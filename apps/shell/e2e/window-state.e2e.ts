import { expect, test } from '@playwright/test';
import { chooseFolder, createProject, launch, type Session } from './support';

interface Geometry {
  x: number;
  y: number;
  width: number;
  height: number;
  maximized: boolean;
}

async function geometry(session: Session): Promise<Geometry> {
  return session.app.evaluate(({ BrowserWindow }) => {
    const window = BrowserWindow.getAllWindows()[0];
    if (!window) throw new Error('no window');
    return { ...window.getNormalBounds(), maximized: window.isMaximized() };
  });
}

test('the window comes back with its size and position after a restart', async () => {
  const first = await launch();
  await first.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setBounds({ x: 60, y: 40, width: 900, height: 650 }));
  const before = await geometry(first);
  await first.close();

  const second = await launch({ userData: first.userData });
  const after = await geometry(second);
  expect(after).toEqual({ ...before, maximized: false });
  expect(after.width).toBe(900);
  expect(after.height).toBe(650);
  await second.close();
});

test('a maximized window is maximized again, and keeps its normal size', async () => {
  const first = await launch();
  await first.app.evaluate(({ BrowserWindow }) => {
    const window = BrowserWindow.getAllWindows()[0];
    window?.setBounds({ x: 30, y: 30, width: 800, height: 600 });
    window?.maximize();
  });
  await expect.poll(async () => (await geometry(first)).maximized).toBe(true);
  const before = await geometry(first);
  await first.close();

  const second = await launch({ userData: first.userData });
  await expect.poll(async () => (await geometry(second)).maximized).toBe(true);
  const after = await geometry(second);
  expect(after.width).toBe(before.width);
  expect(after.height).toBe(before.height);
  await second.close();
});

async function setBounds(session: Session, bounds: { x: number; y: number; width: number; height: number }): Promise<void> {
  await session.app.evaluate(({ BrowserWindow }, b) => BrowserWindow.getAllWindows()[0]?.setBounds(b), bounds);
}

// Inside the display of a CI runner (1024x768, a menu bar on macOS): the window is never moved back inside the screen.
const HOME = { x: 20, y: 40, width: 700, height: 560 };
const PROJECT = { x: 80, y: 60, width: 800, height: 600 };

test('a project and the home screen each keep their own window geometry', async () => {
  const first = await launch();
  const folder = await createProject(first, 'Phare');
  await setBounds(first, PROJECT);
  expect(await geometry(first)).toMatchObject(PROJECT);

  // back to the home screen: it gets its own geometry (none saved yet, so the window keeps the project one)
  await first.page.getByTestId('palette-button').click();
  await first.page.getByTestId('palette-row').filter({ hasText: /Fermer le projet|Close the project/ }).click();
  await expect(first.page.getByTestId('welcome')).toBeVisible();
  await setBounds(first, HOME);
  expect(await geometry(first)).toMatchObject(HOME);

  // opening the project again restores the geometry it had
  await chooseFolder(first.app, folder);
  await first.page.getByTestId('open-project').click();
  await expect(first.page.getByTestId('project-home')).toBeVisible();
  await expect.poll(() => geometry(first)).toMatchObject(PROJECT);
  await first.close();

  // after a restart, the application starts on the home screen geometry, and the project still has its own
  const second = await launch({ userData: first.userData });
  await expect.poll(() => geometry(second)).toMatchObject(HOME);
  await second.page.getByTestId('recent-item').click();
  await expect(second.page.getByTestId('project-home')).toBeVisible();
  await expect.poll(() => geometry(second)).toMatchObject(PROJECT);
  await second.close();
});
