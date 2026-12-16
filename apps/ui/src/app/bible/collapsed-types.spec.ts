import { TestBed } from '@angular/core/testing';
import type { OpenedProject } from '@wyon/core';
import { beforeEach, describe, expect, it } from 'vitest';
import { setupHarness } from '../../testing/harness';
import { ProjectState } from '../core/project/project-state';
import { CollapsedTypes } from './collapsed-types';

const KEY = 'wyon.collapsed-types:';

function openFolder(folder: string): void {
  const state = TestBed.inject(ProjectState);
  state.project.set({ ...(state.project() as OpenedProject), folder });
}

describe('CollapsedTypes', () => {
  beforeEach(() => localStorage.clear());

  it('starts with everything expanded', async () => {
    await setupHarness({ project: true });
    expect(TestBed.inject(CollapsedTypes).collapsed().size).toBe(0);
  });

  it('toggles a type and persists it as a JSON array', async () => {
    await setupHarness({ project: true });
    const service = TestBed.inject(CollapsedTypes);
    const folder = TestBed.inject(ProjectState).project()!.folder;
    service.toggle('character');
    expect([...service.collapsed()]).toEqual(['character']);
    expect(JSON.parse(localStorage.getItem(KEY + folder)!)).toEqual(['character']);
    service.toggle('character');
    expect(service.collapsed().size).toBe(0);
    expect(JSON.parse(localStorage.getItem(KEY + folder)!)).toEqual([]);
  });

  it('collapses and expands a list of types with setAll', async () => {
    await setupHarness({ project: true });
    const service = TestBed.inject(CollapsedTypes);
    service.toggle('place');
    service.setAll(['character', 'item'], true);
    expect([...service.collapsed()].sort()).toEqual(['character', 'item', 'place']);
    service.setAll(['character', 'place'], false);
    expect([...service.collapsed()]).toEqual(['item']);
  });

  it('reloads the persisted state of a new service instance', async () => {
    await setupHarness({ project: true });
    const folder = TestBed.inject(ProjectState).project()!.folder;
    localStorage.setItem(KEY + folder, JSON.stringify(['place']));
    expect([...TestBed.inject(CollapsedTypes).collapsed()]).toEqual(['place']);
  });

  it('keeps a separate state per project folder', async () => {
    await setupHarness({ project: true });
    const service = TestBed.inject(CollapsedTypes);
    openFolder('/projects/a');
    service.toggle('character');
    openFolder('/projects/b');
    expect(service.collapsed().size).toBe(0);
    service.toggle('place');
    openFolder('/projects/a');
    expect([...service.collapsed()]).toEqual(['character']);
    expect(JSON.parse(localStorage.getItem(KEY + '/projects/b')!)).toEqual(['place']);
  });

  it('falls back to an empty set on invalid JSON or a wrong shape', async () => {
    await setupHarness({ project: true });
    const folder = TestBed.inject(ProjectState).project()!.folder;
    localStorage.setItem(KEY + folder, '{not json');
    expect(TestBed.inject(CollapsedTypes).collapsed().size).toBe(0);
    TestBed.resetTestingModule();
    await setupHarness({ project: true });
    localStorage.setItem(KEY + folder, '{"a":1}');
    expect(TestBed.inject(CollapsedTypes).collapsed().size).toBe(0);
  });

  it('keeps the state in memory only when no project is open', async () => {
    await setupHarness();
    const service = TestBed.inject(CollapsedTypes);
    service.toggle('character');
    expect([...service.collapsed()]).toEqual(['character']);
    expect(localStorage.length).toBe(0);
  });
});
