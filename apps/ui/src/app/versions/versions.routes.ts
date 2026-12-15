import type { Routes } from '@angular/router';

/** `/versions` lets the author pick a text; `/versions/:textId` opens the history of one text. */
export const VERSIONS_ROUTES: Routes = [
  { path: '', pathMatch: 'full', loadComponent: () => import('./versions').then((m) => m.Versions) },
  { path: ':textId', loadComponent: () => import('./versions').then((m) => m.Versions) },
];
