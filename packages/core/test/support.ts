import * as exchange from '@wyon/exchange';
import type { ExchangeEngine } from '../src/export/engine';
import type { ProjectDeps } from '../src/project-service';
import { starter } from './language-helpers';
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

/** The real format writers, as the shell passes them. */
export const engine: ExchangeEngine = exchange;

export const HARBOUR = [
  'Marie walked along the harbour at dawn, [^n1]counting the boats.',
  'The fog lifted slowly and the old lighthouse appeared above the roofs.',
  '',
  '[^n1]: The harbour was rebuilt in 1953.',
  '[^n2]: {author todo} SECRET author note',
  '',
].join('\n');

export const LETTER = ['Paul had kept the letter for twenty years without ever opening it.', 'When he finally did, the paper crumbled between his fingers.', ''].join('\n');

/** A project with the exchange engine, one section holding two texts, and one text outside the plan. */
export async function bookProject(deps: ProjectDeps = {}) {
  const store = createMemoryStore();
  const service = await ProjectService.create(
    store,
    { title: 'My novel', language: 'en-GB' },
    { newId: sequentialIds(), now: steppingClock(), exchange: engine, starterProfile: async () => starter('en-GB'), ...deps },
  );
  const part = await service.createSection({ title: 'Part one' });
  const harbour = await service.createText({ title: 'The harbour', body: HARBOUR, parentId: part.id });
  const letter = await service.createText({ title: 'The letter', body: LETTER, parentId: part.id });
  const draft = await service.createText({ title: 'Loose draft', body: 'Not in the plan.\n', attach: false });
  return { store, service, part, harbour, letter, draft };
}
