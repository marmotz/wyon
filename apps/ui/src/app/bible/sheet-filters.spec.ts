import { TestBed } from '@angular/core/testing';
import type { OpenedProject } from '@wyon/core';
import { beforeEach, describe, expect, it } from 'vitest';
import { setupHarness } from '../../testing/harness';
import { ProjectState } from '../core/project/project-state';
import { SheetFilters } from './sheet-filters';

const KEY = 'wyon.sheet-filters:';
const EMPTY = { types: [], statuses: [], tags: [], query: '' };

function openFolder(folder: string): void {
  const state = TestBed.inject(ProjectState);
  state.project.set({ ...(state.project() as OpenedProject), folder });
}

describe('SheetFilters', () => {
  beforeEach(() => localStorage.clear());

  it('returns the empty state when nothing was saved', async () => {
    await setupHarness({ project: true });
    expect(TestBed.inject(SheetFilters).load()).toEqual(EMPTY);
  });

  it('round-trips a saved state', async () => {
    await setupHarness({ project: true });
    const service = TestBed.inject(SheetFilters);
    const state = { types: ['character', 'place'], statuses: ['draft', 'done'], tags: ['hero'], query: 'ann' };
    service.save(state);
    expect(service.load()).toEqual(state);
    const folder = TestBed.inject(ProjectState).project()!.folder;
    expect(JSON.parse(localStorage.getItem(KEY + folder)!)).toEqual(state);
  });

  it('keeps a separate state per project folder', async () => {
    await setupHarness({ project: true });
    const service = TestBed.inject(SheetFilters);
    openFolder('/projects/a');
    service.save({ ...EMPTY, types: ['character'] });
    openFolder('/projects/b');
    expect(service.load()).toEqual(EMPTY);
    service.save({ ...EMPTY, query: 'x' });
    openFolder('/projects/a');
    expect(service.load()).toEqual({ ...EMPTY, types: ['character'] });
  });

  it('falls back to the empty state on invalid JSON or a wrong shape', async () => {
    await setupHarness({ project: true });
    const service = TestBed.inject(SheetFilters);
    const folder = TestBed.inject(ProjectState).project()!.folder;
    localStorage.setItem(KEY + folder, '{not json');
    expect(service.load()).toEqual(EMPTY);
    localStorage.setItem(KEY + folder, '[1,2]');
    expect(service.load()).toEqual(EMPTY);
    localStorage.setItem(KEY + folder, '{"types":"x","statuses":3,"tags":null,"query":{}}');
    expect(service.load()).toEqual(EMPTY);
    localStorage.setItem(KEY + folder, '{"types":["a",1],"statuses":["s",2]}');
    expect(service.load()).toEqual({ ...EMPTY, types: ['a'], statuses: ['s'] });
  });

  it('clears the saved state', async () => {
    await setupHarness({ project: true });
    const service = TestBed.inject(SheetFilters);
    service.save({ ...EMPTY, query: 'x' });
    service.clear();
    expect(service.load()).toEqual(EMPTY);
    expect(localStorage.length).toBe(0);
  });

  it('reads and writes nothing when no project is open', async () => {
    await setupHarness();
    const service = TestBed.inject(SheetFilters);
    service.save({ ...EMPTY, query: 'x' });
    expect(service.load()).toEqual(EMPTY);
    service.clear();
    expect(localStorage.length).toBe(0);
  });
});
