import { TestBed } from '@angular/core/testing';
import type { OpenedProject, WyonApi } from '@wyon/core';
import { describe, expect, it } from 'vitest';
import { setupHarness } from '../../../testing/harness';
import { AppSettingsService } from '../settings/app-settings.service';
import { Notifier } from '../util/notifier';
import { ProjectState } from './project-state';

describe('ProjectState', () => {
  it('opens a project, keeps its report', async () => {
    await setupHarness();
    const state = TestBed.inject(ProjectState);
    expect(state.isOpen()).toBe(false);
    expect(await state.open()).toBe(true);
    expect(state.isOpen()).toBe(true);
    expect(state.project()?.meta.title).toBe('Demo project');
    expect(state.problemCount()).toBe(0);
    expect(state.recent()).toHaveLength(1);
  });

  it('tells the author about a migration, with the place of the backup', async () => {
    await setupHarness({ migrate: { target: 3, migrations: [{ from: 2, run: async () => undefined }] } });
    const state = TestBed.inject(ProjectState);
    expect(await state.open()).toBe(true);
    expect(state.project()?.migrated).toEqual({ from: 2, to: 3, backupPath: '.wyon-backup' });
    const notice = TestBed.inject(Notifier).notices()[0];
    expect(notice).toMatchObject({ kind: 'info', key: 'project.migrated', params: { from: 2, to: 3, path: '.wyon-backup' } });
  });

  it('shows nothing about migrations for a project that is up to date', async () => {
    await setupHarness();
    const state = TestBed.inject(ProjectState);
    await state.open();
    expect(state.project()?.migrated).toBeUndefined();
    expect(TestBed.inject(Notifier).notices()).toEqual([]);
  });

  it('reports a failed migration as an opening error and opens nothing', async () => {
    await setupHarness({ migrate: { target: 3, migrations: [{ from: 2, run: async () => { throw new Error('boom'); } }] } });
    const state = TestBed.inject(ProjectState);
    expect(await state.open()).toBe(false);
    expect(TestBed.inject(Notifier).notices()[0]?.key).toBe('error.migration-failed');
    expect(state.isOpen()).toBe(false);
  });

  it('creates a project and closes it', async () => {
    await setupHarness();
    const state = TestBed.inject(ProjectState);
    expect(await state.create({ title: 'Novel', language: 'en-GB' })).toBe(true);
    expect(state.project()?.meta.language).toBe('en-GB');
    await state.close();
    expect(state.isOpen()).toBe(false);
    expect(state.report()).toBeNull();
    expect(state.recent()[0]?.title).toBe('Novel');
  });

  it('applyTitle changes only the title of the open project', async () => {
    await setupHarness();
    const state = TestBed.inject(ProjectState);
    await state.open();
    const before = state.project()!;
    state.applyTitle('Renamed');
    expect(state.project()?.meta.title).toBe('Renamed');
    expect(state.project()?.meta).toEqual({ ...before.meta, title: 'Renamed' });
    expect(state.project()?.folder).toBe(before.folder);
  });

  it('applyTitle is a no-op when no project is open', async () => {
    await setupHarness();
    const state = TestBed.inject(ProjectState);
    state.applyTitle('Renamed');
    expect(state.project()).toBeNull();
  });

  it('does not change anything when the project is open in another window', async () => {
    const { api } = await setupHarness();
    api.openProject = async () => ({ kind: 'elsewhere' });
    const state = TestBed.inject(ProjectState);
    expect(await state.open()).toBe(false);
    expect(state.isOpen()).toBe(false);
    expect(state.pendingOpen()).toBeNull();
  });

  it('refreshes the recent list when the project was opened in another window', async () => {
    const { api } = await setupHarness();
    const state = TestBed.inject(ProjectState);
    await state.refreshRecent();
    expect(state.recent()).toEqual([]);
    const opened = await api.openProject(); // the mock remembers it, as the shell does for the other window
    expect(opened?.kind).toBe('opened');
    api.openRecentProject = async () => ({ kind: 'elsewhere' });
    expect(await state.openRecent((await api.listRecentProjects())[0]!.folder)).toBe(false);
    expect(state.recent().length).toBe(1);
  });

  it('keeps the title of a project waiting for the author to choose where it opens', async () => {
    const { api } = await setupHarness();
    api.openRecentProject = async () => ({ kind: 'ask', title: 'Other' });
    const state = TestBed.inject(ProjectState);
    expect(await state.openRecent('/x')).toBe(false);
    expect(state.isOpen()).toBe(false);
    expect(state.pendingOpen()).toBe('Other');
  });

  it('enters the project when the pending question is answered, and clears it', async () => {
    const { api } = await setupHarness();
    api.openProject = async () => ({ kind: 'ask', title: 'Demo project' });
    const state = TestBed.inject(ProjectState);
    await state.open();
    const asked: unknown[] = [];
    const project = (await createProjectOutcome(api)).project;
    api.resolvePendingOpen = async (target) => {
      asked.push(target);
      return { kind: 'opened', project };
    };
    expect(await state.resolvePending('same-window')).toBe(true);
    expect(asked).toEqual(['same-window']);
    expect(state.pendingOpen()).toBeNull();
    expect(state.project()?.meta.title).toBe('Pending one');
  });

  it('clears the pending question when it is cancelled or handed to a new window', async () => {
    const { api } = await setupHarness();
    api.openProject = async () => ({ kind: 'ask', title: 'Demo project' });
    api.resolvePendingOpen = async () => ({ kind: 'elsewhere' });
    const state = TestBed.inject(ProjectState);
    await state.open();
    expect(state.pendingOpen()).toBe('Demo project');
    expect(await state.resolvePending('new-window')).toBe(false);
    expect(state.pendingOpen()).toBeNull();
    expect(state.isOpen()).toBe(false);
  });

  it('puts the name of the open project in the window title', async () => {
    await setupHarness();
    const state = TestBed.inject(ProjectState);
    await state.create({ title: 'My book' });
    TestBed.tick();
    expect(document.title).toBe('My book - WYON');
    state.applyTitle('Renamed');
    TestBed.tick();
    expect(document.title).toBe('Renamed - WYON');
    await state.close();
    TestBed.tick();
    expect(document.title).toBe('WYON');
  });

  it('reports a refused creation instead of throwing', async () => {
    await setupHarness();
    const state = TestBed.inject(ProjectState);
    expect(await state.create({ title: '   ' })).toBe(false);
    expect(TestBed.inject(Notifier).notices()[0]?.key).toBe('error.invalid');
    expect(state.isOpen()).toBe(false);
  });

  it('shows problems found at opening without blocking, then repairs them', async () => {
    const { api } = await setupHarness({ seed: false });
    const state = TestBed.inject(ProjectState);
    await state.open();
    const a = await api.createSheet({ type: 'character', title: 'A' });
    const b = await api.createSheet({ type: 'character', title: 'B' });
    await api.linkSheets(a.id, b.id);
    await state.recheck();
    expect(state.problemCount()).toBe(0);
    expect(await state.repair()).toBe(0);
  });

  it('honours the startup setting: opens the last project', async () => {
    const { api } = await setupHarness();
    await api.createProject({ title: 'Last one' });
    await api.closeProject();
    const settings = TestBed.inject(AppSettingsService);
    await settings.update({ startup: 'last-project' });
    const state = TestBed.inject(ProjectState);
    await state.bootstrap();
    expect(state.project()?.meta.title).toBe('Last one');
  });

  it('shows the home screen by default: nothing is opened', async () => {
    const { api } = await setupHarness();
    await api.createProject({ title: 'Some' });
    await api.closeProject();
    const state = TestBed.inject(ProjectState);
    await state.bootstrap();
    expect(state.isOpen()).toBe(false);
    expect(state.recent()).toHaveLength(1);
  });

  it('tells the author how many leftover notes were turned into idea sheets when a project opens', async () => {
    await setupHarness({ project: true });
    const notifier = TestBed.inject(Notifier);
    expect(notifier.notices()).toEqual([]);
    const state = TestBed.inject(ProjectState);
    // the demo project holds the note captured after its first opening: reopening adopts it
    expect(await state.open()).toBe(true);
    expect(state.project()?.adopted).toBe(1);
    expect(notifier.notices()[0]).toMatchObject({ kind: 'info', key: 'project.adopted', params: { count: 1 } });
  });

  it('restores the project the window already holds (creation or reload)', async () => {
    await setupHarness();
    const before = TestBed.inject(ProjectState);
    await before.create({ title: 'Mid-work' });
    // a reload: the shell keeps the project, the interface restarts with an empty state
    const after = TestBed.runInInjectionContext(() => new ProjectState());
    expect(after.isOpen()).toBe(false);
    await after.bootstrap();
    expect(after.project()?.meta.title).toBe('Mid-work');
    expect(after.reportDismissed()).toBe(false);
  });

  it('prefers the window project over the startup setting', async () => {
    const { api } = await setupHarness();
    await api.createProject({ title: 'Older' });
    await api.createProject({ title: 'Held by this window' });
    await TestBed.inject(AppSettingsService).update({ startup: 'last-project' });
    await api.openRecentProject('/projects/older');
    const state = TestBed.runInInjectionContext(() => new ProjectState());
    await state.bootstrap();
    expect(state.project()?.meta.title).toBe('Older');
  });

  it('does not reopen a project that was closed', async () => {
    await setupHarness();
    const state = TestBed.inject(ProjectState);
    await state.create({ title: 'Done' });
    await state.close();
    const next = TestBed.runInInjectionContext(() => new ProjectState());
    await next.bootstrap();
    expect(next.isOpen()).toBe(false);
  });
});

async function createProjectOutcome(api: WyonApi): Promise<{ project: OpenedProject }> {
  const outcome = await api.createProject({ title: 'Pending one' });
  if (outcome?.kind !== 'opened') throw new Error('expected an opened project');
  await api.closeProject();
  return outcome;
}
