import type { Routes } from '@angular/router';

/** Routes of the bible space, mounted under `/bible`. */
export const BIBLE_ROUTES: Routes = [
  { path: '', loadComponent: () => import('./sheet-list').then((m) => m.SheetList) },
  { path: 'map', loadComponent: () => import('./map/link-map-page').then((m) => m.LinkMapPage) },
  { path: 'sheets/:id', loadComponent: () => import('./sheet-editor').then((m) => m.SheetEditor) },
];
