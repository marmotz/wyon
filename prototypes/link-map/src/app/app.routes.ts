import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'foblex' },
  { path: 'foblex', loadComponent: () => import('./foblex/foblex-map').then((m) => m.FoblexMap) },
  { path: 'timeline', loadComponent: () => import('./timeline/timeline-demo').then((m) => m.TimelineDemo) },
  { path: 'ng-diagram', loadComponent: () => import('./ngdiagram/ngdiagram-map').then((m) => m.NgDiagramMap) },
];
