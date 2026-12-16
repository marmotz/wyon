import type { Routes } from '@angular/router';

/** Routes of the bible space, mounted under `/bible`: the map is a full page, the rest shares the list on the left. */
export const BIBLE_ROUTES: Routes = [
  { path: 'map', loadComponent: () => import('./map/link-map-page').then((m) => m.LinkMapPage) },
  {
    path: '',
    loadComponent: () => import('./bible-layout').then((m) => m.BibleLayout),
    children: [
      { path: '', loadComponent: () => import('./bible-layout').then((m) => m.BibleEmpty) },
      { path: 'sheets/:id', loadComponent: () => import('./sheet-editor').then((m) => m.SheetEditor) },
    ],
  },
];
