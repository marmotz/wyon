import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { buildRoutes } from '../app.routes';
import { provideCommands, CommandRegistry } from '../core/commands/command-registry';
import { ProjectState } from '../core/project/project-state';
import { UiPrefs } from '../core/settings/ui-prefs';
import { SPACES } from '../spaces';
import { setupHarness, waitFor } from '../../testing/harness';

const wait = (ms = 25): Promise<void> => new Promise((r) => setTimeout(r, ms));

async function registry(project = true, providers: Parameters<typeof setupHarness>[0] = {}) {
  await setupHarness({ project, routes: buildRoutes(SPACES), ...providers });
  const r = TestBed.inject(CommandRegistry);
  r.init();
  return r;
}

describe('shell commands', () => {
  it('registers one navigation command per space', async () => {
    const r = await registry();
    for (const space of SPACES) {
      expect(r.get(`nav.${space.id}`)?.labelKey).toBe(space.labelKey);
    }
  });

  it('gives the main spaces Alt+number shortcuts in navigation order', async () => {
    const r = await registry();
    expect(['welcome', 'home', 'inbox', 'bible'].map((id) => r.shortcutOf(`nav.${id}`))).toEqual(['Alt+1', 'Alt+2', 'Alt+3', 'Alt+4']);
    expect(r.shortcutOf('nav.settings')).toBe('Mod+,');
  });

  it('no two default shortcuts collide', async () => {
    const r = await registry();
    const combos = r.all().map((c) => r.shortcutOf(c.id)).filter(Boolean);
    expect(new Set(combos).size).toBe(combos.length);
  });

  it('every command has a label key present in the language packs', async () => {
    const r = await registry();
    const fr = (await import('../../../../../languages/fr/ui.json')).default as Record<string, string>;
    for (const c of r.all()) {
      expect(fr[c.labelKey], c.id).toBeTruthy();
      if (c.groupKey) expect(fr[c.groupKey], c.id).toBeTruthy();
    }
  });

  it('opens and closes a project from the palette commands', async () => {
    const r = await registry(false);
    expect(r.available().some((c) => c.id === 'project.close')).toBe(false);
    await r.run('project.open');
    await wait();
    expect(TestBed.inject(ProjectState).isOpen()).toBe(true);
    expect(TestBed.inject(Router).url).toBe('/home');
    await r.run('project.close');
    await wait();
    expect(TestBed.inject(ProjectState).isOpen()).toBe(false);
    expect(TestBed.inject(Router).url).toBe('/welcome');
  });

  it('opens the sheet creation form through the palette', async () => {
    const r = await registry();
    await r.run('sheet.new');
    await waitFor(() => TestBed.inject(Router).url === '/bible?new=1');
  });

  it('toggles the theme and the panel side', async () => {
    localStorage.clear(); // preferences of another test file must not leak in
    const r = await registry();
    const prefs = TestBed.inject(UiPrefs);
    await r.run('theme.toggle');
    expect(prefs.prefs().theme).toBe('dark');
    await r.run('panel.side');
    expect(prefs.prefs().panelSide).toBe('left');
  });

  it('re-checks consistency and repairs from the palette', async () => {
    const r = await registry();
    expect(await r.run('consistency.recheck')).toBe(true);
    expect(await r.run('consistency.repair')).toBe(true);
  });

  it('a feature adds its own commands with provideCommands, without touching the shell', async () => {
    let ran = 0;
    const r = await registry(true, {
      providers: [provideCommands(() => [{ id: 'write.open', labelKey: 'nav.home', shortcut: 'Alt+W', run: () => void ran++ }])],
    });
    expect(r.get('write.open')).toBeTruthy();
    r.handleKey({ key: 'w', altKey: true, ctrlKey: false, metaKey: false, shiftKey: false });
    expect(ran).toBe(1);
  });
});
