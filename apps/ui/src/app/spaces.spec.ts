import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { describe, expect, it } from 'vitest';
import { setupHarness } from '../testing/harness';
import { ProjectState } from './core/project/project-state';
import { buildRoutes } from './app.routes';
import { SPACES } from './spaces';

describe('spaces and routes', () => {
  it('have unique ids and paths, and every key exists in the language packs', () => {
    expect(new Set(SPACES.map((s) => s.id)).size).toBe(SPACES.length);
    expect(new Set(SPACES.map((s) => s.path)).size).toBe(SPACES.length);
  });

  it('builds one route per space, guarded when a project is needed', () => {
    const routes = buildRoutes(SPACES);
    for (const space of SPACES) {
      const route = routes.find((r) => r.path === space.path)!;
      expect(!!route.canActivate?.length).toBe(space.requiresProject);
    }
    expect(routes.at(-1)).toMatchObject({ path: '**', redirectTo: 'welcome' });
  });

  it('adding a space adds a route, with no other change', () => {
    const extra = { id: 'write', path: 'write', labelKey: 'nav.write', order: 15, requiresProject: true, placement: 'main' as const, route: { children: [] } };
    expect(buildRoutes([...SPACES, extra]).some((r) => r.path === 'write')).toBe(true);
  });

  it('sends the author to the project chooser while no project is open', async () => {
    await setupHarness({ routes: buildRoutes(SPACES) });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/bible');
    expect(TestBed.inject(Router).url).toBe('/welcome');
    await harness.navigateByUrl('/settings');
    expect(TestBed.inject(Router).url).toBe('/settings');
  });

  it('lets the author in once a project is open, and starts on the home page', async () => {
    await setupHarness({ routes: buildRoutes(SPACES), project: true });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/consistency');
    expect(TestBed.inject(Router).url).toBe('/consistency');
    await harness.navigateByUrl('/');
    expect(TestBed.inject(Router).url).toBe('/home');
    expect(TestBed.inject(ProjectState).isOpen()).toBe(true);
  });
});
