import { UrlSegment, type Routes } from '@angular/router';

/**
 * Routes of the writing space: `/writing` and `/writing/:id` are the same screen, so moving between texts keeps the
 * editor (and its place) alive instead of rebuilding it.
 */
export const WRITING_ROUTES: Routes = [
  {
    matcher: (segments) =>
      segments.length <= 1 ? { consumed: segments, ...(segments[0] ? { posParams: { id: new UrlSegment(segments[0].path, {}) } } : {}) } : null,
    loadComponent: () => import('./writing').then((m) => m.Writing),
  },
];
