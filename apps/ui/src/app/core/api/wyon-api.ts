import { InjectionToken } from '@angular/core';
import type { WyonApi } from '@wyon/core';
import { createMockApi } from './mock-api';

declare global {
  interface Window {
    /** Provided by the shell's preload script. Absent when the page runs in a plain browser. */
    wyon?: WyonApi;
  }
}

/**
 * The only door to the project and the application settings. In the desktop shell it is the preload bridge;
 * in a plain browser (development, tests) it is an in-memory implementation built on the same core services.
 */
export const WYON_API = new InjectionToken<WyonApi>('WyonApi', {
  providedIn: 'root',
  factory: () => (typeof window !== 'undefined' && window.wyon ? window.wyon : createMockApi()),
});
