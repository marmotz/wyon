import { createMemoryStore, type MemoryStore } from '../src/memory-store';
import { ProjectService } from '../src/project-service';

/** Identifiers `p1`, `p2`, ... so tests can name what they create. */
export function sequentialIds(prefix = 'p'): () => string {
  let n = 0;
  return () => `${prefix}${++n}`;
}

/** A clock that moves one second per call, from 2026-12-15T10:00:00Z. */
export function steppingClock(): () => Date {
  let n = 0;
  return () => new Date(Date.UTC(2026, 11, 15, 10, 0, n++));
}

export async function newProject(title = 'My novel'): Promise<{ store: MemoryStore; service: ProjectService }> {
  const store = createMemoryStore();
  const service = await ProjectService.create(store, { title }, { newId: sequentialIds(), now: steppingClock() });
  return { store, service };
}

/** Reopens the same store with a fresh service (and fresh identifiers). */
export async function reopen(store: MemoryStore, prefix = 'q') {
  return ProjectService.open(store, { newId: sequentialIds(prefix), now: steppingClock() });
}

export const MARKER = 'title: Test\n';
