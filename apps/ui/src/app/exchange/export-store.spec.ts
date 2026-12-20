import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { reviewed } from '../../testing/reviewed-project';
import { Notifier } from '../core/util/notifier';
import { ExportStore } from './export-store';

describe('ExportStore', () => {
  it('lists the kept Word exports and deletes one', async () => {
    await reviewed();
    const store = TestBed.inject(ExportStore);
    await store.load();
    expect(store.snapshots()).toHaveLength(1);
    expect(await store.deleteSnapshot(store.snapshots()[0]!.exportId)).toBe(true);
    expect(store.snapshots()).toEqual([]);
  });

  it('shows a notice when a kept export cannot be deleted', async () => {
    await reviewed();
    const store = TestBed.inject(ExportStore);
    expect(await store.deleteSnapshot('../escape')).toBe(false);
    expect(TestBed.inject(Notifier).notices()).not.toHaveLength(0);
  });
});
