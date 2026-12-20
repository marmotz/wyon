import { inject } from '@angular/core';
import { Router, type CanActivateFn, type Routes } from '@angular/router';
import { ProjectState } from './core/project/project-state';
import { ChangelogState } from './changelog/changelog-state';
import { SPACES, type SpaceDefinition } from './spaces';

/** Sends the author to the project chooser when no project is open. Nothing else is ever blocked (D9). */
export const projectGuard: CanActivateFn = () => {
  return inject(ProjectState).isOpen() ? true : inject(Router).parseUrl('/welcome');
};

/** Where a launch lands: the changelog right after an update, otherwise the project or the project chooser. */
function startPath(): string {
  const project = inject(ProjectState);
  if (inject(ChangelogState).takePending()) return 'changelog';
  return project.isOpen() ? 'home' : 'welcome';
}

export function buildRoutes(spaces: readonly SpaceDefinition[]): Routes {
  return [
    { path: '', pathMatch: 'full', redirectTo: () => startPath() },
    ...spaces.map((space) => ({
      path: space.path,
      ...space.route,
      ...(space.requiresProject ? { canActivate: [projectGuard, ...(space.route.canActivate ?? [])] } : {}),
    })),
    { path: '**', redirectTo: 'welcome' },
  ];
}

export const routes: Routes = buildRoutes(SPACES);
