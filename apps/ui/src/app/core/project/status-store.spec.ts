import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { setupHarness } from '../../../testing/harness';
import { WYON_API } from '../api/wyon-api';
import { ProjectState } from './project-state';
import { StatusStore } from './status-store';

describe('StatusStore', () => {
  beforeEach(() => sessionStorage.clear());

  it('is empty without a project', async () => {
    await setupHarness();
    expect(TestBed.inject(StatusStore).statuses()).toEqual([]);
  });

  it('loads the project statuses when a project opens', async () => {
    await setupHarness();
    const store = TestBed.inject(StatusStore);
    await TestBed.inject(ProjectState).open();
    await TestBed.inject(StatusStore).refresh();
    expect(store.statuses().map((s) => s.id)).toEqual(['todo', 'done']);
    expect(store.statuses()[0]?.color).toBe('orange');
  });

  it('labels a status by its name, else by the translation of its id', async () => {
    await setupHarness();
    const store = TestBed.inject(StatusStore);
    await TestBed.inject(ProjectState).open();
    await TestBed.inject(WYON_API).updateProjectSettings({
      statuses: [
        { id: 'todo', color: 'orange' },
        { id: 'draft', name: 'First draft', color: 'blue' },
      ],
    });
    await store.refresh();
    expect(store.label('draft')).toBe('First draft');
    expect(store.options().map((o) => o.id)).toEqual(['todo', 'draft']);
    expect(store.options()[1]?.label).toBe('First draft');
    expect(store.label('todo')).not.toBe('First draft');
  });

  it('gives the colour of a known status and nothing for an unknown or missing one', async () => {
    await setupHarness();
    const store = TestBed.inject(StatusStore);
    store.apply([{ id: 'x', color: 'purple' }]);
    expect(store.color('x')).toBe('purple');
    expect(store.color('gone')).toBeUndefined();
    expect(store.color(undefined)).toBeUndefined();
  });

  it('takes the statuses of a settings update as they are', async () => {
    await setupHarness();
    const store = TestBed.inject(StatusStore);
    store.apply([{ id: 'x', name: 'Ex', color: 'blue' }]);
    expect(store.statuses()).toEqual([{ id: 'x', name: 'Ex', color: 'blue' }]);
  });

  it('empties when the project closes', async () => {
    await setupHarness();
    const store = TestBed.inject(StatusStore);
    const state = TestBed.inject(ProjectState);
    await state.open();
    await store.refresh();
    await state.close();
    TestBed.tick();
    expect(store.statuses()).toEqual([]);
  });
});
