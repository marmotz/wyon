import { expect, test } from '@playwright/test';
import { launch, type Session } from './support';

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
