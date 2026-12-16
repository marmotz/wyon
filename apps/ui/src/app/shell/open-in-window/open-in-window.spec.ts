import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import type { OpenTarget } from '@wyon/core';
import { describe, expect, it, vi } from 'vitest';
import { ProjectState } from '../../core/project/project-state';
import { AppSettingsService } from '../../core/settings/app-settings.service';
import { byTestId, setupHarness } from '../../../testing/harness';
import { OpenInWindow } from './open-in-window';

async function render() {
  const { api } = await setupHarness({ routes: [{ path: 'home', children: [] }] });
  const resolved: (OpenTarget | 'cancel')[] = [];
  api.resolvePendingOpen = vi.fn(async (target: OpenTarget | 'cancel') => {
    resolved.push(target);
    return null;
  });
  const project = TestBed.inject(ProjectState);
  const fixture = TestBed.createComponent(OpenInWindow);
  const el = fixture.nativeElement as HTMLElement;
  await fixture.whenStable();
  const ask = async (): Promise<void> => {
    project.pendingOpen.set('The Long Night');
    await fixture.whenStable();
  };
  return { api, project, fixture, el, resolved, ask, app: TestBed.inject(AppSettingsService) };
}

describe('OpenInWindow', () => {
  it('shows nothing while no open is pending', async () => {
    const { el } = await render();
    expect(el.querySelector('[data-testid="open-in-window"]')).toBeNull();
  });

  it('asks about the project title with the three choices and an unticked box', async () => {
    const { el, ask } = await render();
    await ask();
    expect(byTestId(el, 'open-in-window-project').textContent).toContain('The Long Night');
    expect(byTestId(el, 'open-in-window-new').textContent).toContain('new window');
    expect(byTestId(el, 'open-in-window-same').textContent).toContain('this window');
    expect(byTestId(el, 'open-in-window-cancel')).toBeTruthy();
    expect(byTestId<HTMLInputElement>(el, 'open-in-window-remember').checked).toBe(false);
  });

  it.each([
    ['open-in-window-new', 'new-window'],
    ['open-in-window-same', 'same-window'],
  ] as const)('%s resolves with %s and remembers nothing by default', async (id, target) => {
    const { api, el, ask, fixture, resolved, project } = await render();
    await ask();
    byTestId(el, id).click();
    await fixture.whenStable();
    expect(resolved).toEqual([target]);
    expect(project.pendingOpen()).toBeNull();
    expect((await api.getSettings()).openTarget).toBe('ask');
  });

  it.each([
    ['open-in-window-new', 'new-window'],
    ['open-in-window-same', 'same-window'],
  ] as const)('with the box ticked, %s saves openTarget %s before resolving', async (id, target) => {
    const { api, el, ask, fixture, resolved, app } = await render();
    await ask();
    const box = byTestId<HTMLInputElement>(el, 'open-in-window-remember');
    box.click();
    byTestId(el, id).click();
    await fixture.whenStable();
    expect((await api.getSettings()).openTarget).toBe(target);
    expect(app.settings().openTarget).toBe(target);
    expect(resolved).toEqual([target]);
  });

  it('cancels without saving anything, even with the box ticked', async () => {
    const { api, el, ask, fixture, resolved } = await render();
    await ask();
    const box = byTestId<HTMLInputElement>(el, 'open-in-window-remember');
    box.click();
    byTestId(el, 'open-in-window-cancel').click();
    await fixture.whenStable();
    expect(resolved).toEqual(['cancel']);
    expect((await api.getSettings()).openTarget).toBe('ask');
  });

  it('cancels with Escape and with a click on the backdrop', async () => {
    const { el, ask, fixture, resolved } = await render();
    await ask();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await fixture.whenStable();
    await ask();
    byTestId(el, 'open-in-window').click();
    await fixture.whenStable();
    expect(resolved).toEqual(['cancel', 'cancel']);
  });

  it('forgets a ticked box when the question comes back', async () => {
    const { el, ask, fixture, project } = await render();
    await ask();
    const box = byTestId<HTMLInputElement>(el, 'open-in-window-remember');
    box.click();
    project.pendingOpen.set(null);
    await fixture.whenStable();
    await ask();
    expect(byTestId<HTMLInputElement>(el, 'open-in-window-remember').checked).toBe(false);
  });

  it('goes to the project home once the project is opened in this window', async () => {
    const { api, el, ask, fixture, resolved } = await render();
    const opened = await api.openProject();
    api.resolvePendingOpen = vi.fn(async (target: OpenTarget | 'cancel') => {
      resolved.push(target);
      return opened;
    });
    await ask();
    byTestId(el, 'open-in-window-same').click();
    await new Promise((r) => setTimeout(r, 20));
    expect(TestBed.inject(ProjectState).isOpen()).toBe(true);
    expect(TestBed.inject(Router).url).toBe('/home');
  });

  it('stays where it is when the project goes to a new window', async () => {
    const { el, ask, fixture } = await render();
    await ask();
    byTestId(el, 'open-in-window-new').click();
    await fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/');
  });
});
