import { type Route } from '@angular/router';
import type { Signal } from '@angular/core';
import { inject } from '@angular/core';
import { ProjectState } from './core/project/project-state';

/**
 * A space of the application (screens.md): a route plus its entry in the left navigation and in the
 * palette. The editor, structure, timelines, progress, versions and export screens plug in by adding
 * one entry to {@link SPACES}; nothing else in the shell changes.
 */
export interface SpaceDefinition {
  readonly id: string;
  /** Route path, without the leading slash. */
  readonly path: string;
  /** Interface key of the name. */
  readonly labelKey: string;
  /** Position in the navigation (ascending). */
  readonly order: number;
  /** Needs an open project: hidden from the navigation and guarded otherwise. */
  readonly requiresProject: boolean;
  /** `main` spaces get an `Alt+<n>` shortcut by default; `footer` ones sit at the bottom of the bar. */
  readonly placement: 'main' | 'footer';
  /** Passive counter next to the name (D9). Called once, in an injection context. */
  readonly badge?: () => Signal<number>;
  /** The route without its path: `loadComponent` or `loadChildren` (lazy), plus any guards or data. */
  readonly route: Omit<Route, 'path'>;
}

export const SPACES: readonly SpaceDefinition[] = [
  {
    id: 'welcome',
    path: 'welcome',
    labelKey: 'nav.welcome',
    order: 0,
    requiresProject: false,
    placement: 'main',
    route: { loadComponent: () => import('./welcome/welcome').then((m) => m.Welcome) },
  },
  {
    id: 'home',
    path: 'home',
    labelKey: 'nav.home',
    order: 10,
    requiresProject: true,
    placement: 'main',
    route: { loadComponent: () => import('./home/project-home').then((m) => m.ProjectHome) },
  },
  {
    id: 'inbox',
    path: 'inbox',
    labelKey: 'nav.inbox',
    order: 20,
    requiresProject: true,
    placement: 'main',
    badge: () => inject(ProjectState).inboxCount,
    route: { loadComponent: () => import('./inbox/inbox').then((m) => m.Inbox) },
  },
  {
    id: 'bible',
    path: 'bible',
    labelKey: 'nav.bible',
    order: 30,
    requiresProject: true,
    placement: 'main',
    route: { loadChildren: () => import('./bible/bible.routes').then((m) => m.BIBLE_ROUTES) },
  },
  {
    id: 'structure',
    path: 'structure',
    labelKey: 'nav.structure',
    order: 40,
    requiresProject: true,
    placement: 'main',
    route: { loadComponent: () => import('./structure/structure').then((m) => m.Structure) },
  },
  {
    id: 'writing',
    path: 'writing',
    labelKey: 'nav.writing',
    order: 50,
    requiresProject: true,
    placement: 'main',
    route: { loadChildren: () => import('./writing/writing.routes').then((m) => m.WRITING_ROUTES) },
  },
  {
    id: 'consistency',
    path: 'consistency',
    labelKey: 'nav.consistency',
    order: 80,
    requiresProject: true,
    placement: 'footer',
    badge: () => inject(ProjectState).problemCount,
    route: { loadComponent: () => import('./consistency/consistency').then((m) => m.Consistency) },
  },
  {
    id: 'settings',
    path: 'settings',
    labelKey: 'nav.settings',
    order: 90,
    requiresProject: false,
    placement: 'footer',
    route: { loadComponent: () => import('./settings/settings').then((m) => m.Settings) },
  },
];
