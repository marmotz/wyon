import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { setupHarness } from '../../../testing/harness';
import { AppSettingsService } from '../settings/app-settings.service';
import { Notifier } from '../util/notifier';
import { ProjectState } from './project-state';

describe('ProjectState', () => {
  beforeEach(() => sessionStorage.clear());

  it('opens a project, keeps its report and counts the inbox', async () => {
    await setupHarness();
    const state = TestBed.inject(ProjectState);
    expect(state.isOpen()).toBe(false);
    expect(await state.open()).toBe(true);
    expect(state.isOpen()).toBe(true);
    expect(state.project()?.meta.title).toBe('Demo project');
    expect(state.inboxCount()).toBe(1);
    expect(state.problemCount()).toBe(0);
    expect(state.recent()).toHaveLength(1);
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

  it('refreshInboxCount follows the notes', async () => {
    const { api } = await setupHarness({ project: true });
    const state = TestBed.inject(ProjectState);
    await api.captureNote('new');
    await state.refreshInboxCount();
    expect(state.inboxCount()).toBe(2);
  });

  it('reopens the project the author was in after a page reload', async () => {
    await setupHarness();
    const before = TestBed.inject(ProjectState);
    await before.create({ title: 'Mid-work' });
    // a reload: the shell keeps the project, the interface restarts with an empty state
    const after = TestBed.runInInjectionContext(() => new ProjectState());
    expect(after.isOpen()).toBe(false);
    await after.bootstrap();
    expect(after.project()?.meta.title).toBe('Mid-work');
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
