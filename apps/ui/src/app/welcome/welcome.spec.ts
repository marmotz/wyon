import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { ProjectState } from '../core/project/project-state';
import { allByTestId, byTestId, chooseOption, fill, setupHarness } from '../../testing/harness';
import { TranslocoService } from '@jsverse/transloco';
import { formatTimestamp } from '../shared/ui/date-format';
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
    expect(el.querySelector('[data-testid="create-dialog"]')).toBeNull();
    byTestId(el, 'new-project').click();
    await fixture.whenStable();
    expect((byTestId(el, 'create-project') as HTMLButtonElement).disabled).toBe(true);
    byTestId(el, 'create-dialog').click();
    await fixture.whenStable();
    expect(el.querySelector('[data-testid="create-dialog"]')).toBeNull();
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
    byTestId(el, 'new-project').click();
    await fixture.whenStable();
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
    const titles = allByTestId(fixture.nativeElement, 'recent-title');
    expect(titles.map((i) => i.textContent?.trim())).toEqual(['Second', 'First']);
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
    const titles = allByTestId(fixture.nativeElement, 'recent-title');
    expect(titles.map((i) => i.textContent?.trim())).toEqual(['First']);
  });

  it('shows an initial on each recent project and marks the open one', async () => {
    const { api } = await setupHarness({ routes });
    await api.createProject({ title: 'First' });
    await api.closeProject();
    const state = TestBed.inject(ProjectState);
    await state.create({ title: 'Second', language: 'fr' });
    const fixture = TestBed.createComponent(Welcome);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const items = allByTestId(el, 'recent-item');
    expect(items.map((i) => i.querySelector('[data-testid="avatar-initial"]')?.textContent?.trim())).toEqual(['S', 'F']);
    expect(items.map((i) => i.querySelector('[data-testid="welcome-current"]') !== null)).toEqual([true, false]);
  });

  it('says when each recent project was last opened', async () => {
    const { api } = await setupHarness({ routes });
    await api.createProject({ title: 'First' });
    await api.closeProject();
    await TestBed.inject(ProjectState).refreshRecent();
    const fixture = TestBed.createComponent(Welcome);
    await fixture.whenStable();
    const [first] = await api.listRecentProjects();
    expect(allByTestId(fixture.nativeElement, 'recent-item')[0]!.textContent).toContain(`Last opened on ${formatTimestamp(first!.openedAt, TestBed.inject(TranslocoService))}`);
  });

  it('closes the creation window when the author is asked where to open the project', async () => {
    const { api } = await setupHarness({ routes });
    api.createProject = vi.fn(async () => ({ kind: 'ask' as const, title: 'My novel' }));
    const fixture = TestBed.createComponent(Welcome);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    byTestId(el, 'new-project').click();
    await fixture.whenStable();
    fill(byTestId(el, 'new-title'), 'My novel');
    await fixture.whenStable();
    byTestId(el, 'create-project').click();
    await new Promise((r) => setTimeout(r, 20));
    await fixture.whenStable();
    expect(el.querySelector('[data-testid="create-dialog"]')).toBeNull();
    expect(TestBed.inject(ProjectState).pendingOpen()).toBe('My novel');
  });

  describe('creating where a project already is', () => {
    async function refused(nested: boolean) {
      const { api } = await setupHarness({ routes });
      api.createProject = vi.fn(async () => ({ kind: 'exists' as const, folder: '/books/old', nested }));
      const fixture = TestBed.createComponent(Welcome);
      await fixture.whenStable();
      const el = fixture.nativeElement as HTMLElement;
      const settle = async () => {
        await new Promise((r) => setTimeout(r, 20));
        await fixture.whenStable();
      };
      byTestId(el, 'new-project').click();
      await fixture.whenStable();
      fill(byTestId(el, 'new-title'), 'My novel');
      await fixture.whenStable();
      byTestId(el, 'create-project').click();
      await settle();
      return { api, el, settle };
    }

    it.each([
      [false, 'already a WYON project in this folder'],
      [true, 'is inside the WYON project'],
    ])('explains it, in place of the form (nested: %s)', async (nested, message) => {
      const { el } = await refused(nested);
      expect(byTestId(el, 'existing-message').textContent).toContain(message);
      expect(byTestId(el, 'existing-message').textContent).toContain('/books/old');
      expect(el.querySelector('[data-testid="create-dialog"]')).toBeNull();
    });

    it('opens the existing project', async () => {
      const { api, el, settle } = await refused(false);
      const opened = await api.openProject();
      api.openExistingProject = vi.fn(async () => opened);
      byTestId(el, 'existing-open').click();
      await settle();
      expect(TestBed.inject(Router).url).toBe('/home');
      expect(el.querySelector('[data-testid="existing-project"]')).toBeNull();
      expect(el.querySelector('[data-testid="create-dialog"]')).toBeNull();
    });

    it('asks for another folder, and keeps the form when that is cancelled', async () => {
      const { api, el, settle } = await refused(false);
      api.createProject = vi.fn(async () => null);
      byTestId(el, 'existing-other').click();
      await settle();
      expect(api.createProject).toHaveBeenCalledWith({ title: 'My novel', language: 'fr' });
      expect(el.querySelector('[data-testid="existing-project"]')).toBeNull();
      expect((byTestId(el, 'new-title') as HTMLInputElement).value).toBe('My novel');
    });

    it('gives up on cancel', async () => {
      const { el, settle } = await refused(false);
      byTestId(el, 'existing-cancel').click();
      await settle();
      expect(el.querySelector('[data-testid="existing-project"]')).toBeNull();
      expect(el.querySelector('[data-testid="create-dialog"]')).toBeNull();
    });
  });
});
