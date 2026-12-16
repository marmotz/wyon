import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { ProjectState } from '../core/project/project-state';
import { allByTestId, byTestId, chooseOption, fill, setupHarness } from '../../testing/harness';
import { Welcome } from './welcome';

const routes = [{ path: 'home', children: [] }];

describe('Welcome', () => {
  it('offers to open and create, and says there is no recent project yet', async () => {
    await setupHarness({ routes });
    const fixture = TestBed.createComponent(Welcome);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(byTestId(el, 'open-project')).toBeTruthy();
    expect(byTestId(el, 'recent-empty')).toBeTruthy();
    expect((byTestId(el, 'create-project') as HTMLButtonElement).disabled).toBe(true);
  });

  it('reloads the recent list when it is shown', async () => {
    const { api } = await setupHarness({ routes });
    await api.openProject(); // opened elsewhere (another window): the state does not know yet
    const fixture = TestBed.createComponent(Welcome);
    await fixture.whenStable();
    expect(TestBed.inject(ProjectState).recent().length).toBe(1);
  });

  it('opens a project and goes to the project home', async () => {
    await setupHarness({ routes });
    const fixture = TestBed.createComponent(Welcome);
    await fixture.whenStable();
    byTestId(fixture.nativeElement, 'open-project').click();
    await new Promise((r) => setTimeout(r, 20));
    expect(TestBed.inject(ProjectState).isOpen()).toBe(true);
    expect(TestBed.inject(Router).url).toBe('/home');
  });

  it('creates a project with a title and a work language', async () => {
    await setupHarness({ routes });
    const fixture = TestBed.createComponent(Welcome);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    fill(byTestId(el, 'new-title'), 'My novel');
    await chooseOption(fixture, el, 'new-language', 'en-US');
    await fixture.whenStable();
    byTestId(el, 'create-project').click();
    await new Promise((r) => setTimeout(r, 20));
    const project = TestBed.inject(ProjectState).project();
    expect(project?.meta.title).toBe('My novel');
    expect(project?.meta.language).toBe('en-US');
  });

  it('lists recent projects, newest first, and reopens one', async () => {
    const { api } = await setupHarness({ routes });
    await api.createProject({ title: 'First' });
    await api.createProject({ title: 'Second' });
    await api.closeProject();
    const state = TestBed.inject(ProjectState);
    await state.refreshRecent();
    const fixture = TestBed.createComponent(Welcome);
    await fixture.whenStable();
    const items = allByTestId(fixture.nativeElement, 'recent-item');
    expect(items.map((i) => i.textContent?.trim())).toEqual(['Second', 'First']);
    items[1]!.click();
    await new Promise((r) => setTimeout(r, 20));
    expect(state.project()?.meta.title).toBe('First');
  });

  it('asks for the recent projects when displayed and drops an entry the API no longer returns', async () => {
    const { api } = await setupHarness({ routes });
    await api.createProject({ title: 'First' });
    await api.createProject({ title: 'Second' });
    await api.closeProject();
    const state = TestBed.inject(ProjectState);
    await state.refreshRecent();
    expect(state.recent().map((r) => r.title)).toEqual(['Second', 'First']);

    const all = await api.listRecentProjects();
    const list = vi.spyOn(api, 'listRecentProjects').mockResolvedValue(all.filter((r) => r.title !== 'Second'));
    const fixture = TestBed.createComponent(Welcome);
    await fixture.whenStable();

    expect(list).toHaveBeenCalledTimes(1);
    const items = allByTestId(fixture.nativeElement, 'recent-item');
    expect(items.map((i) => i.textContent?.trim())).toEqual(['First']);
  });
});
