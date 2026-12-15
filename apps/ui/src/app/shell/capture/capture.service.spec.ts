import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProjectState } from '../../core/project/project-state';
import { Notifier } from '../../core/util/notifier';
import { setupHarness } from '../../../testing/harness';
import { CAPTURE_SAVE_DELAY_MS, CaptureService } from './capture.service';

describe('CaptureService', () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }));
  afterEach(() => vi.useRealTimers());

  it('refuses to open without a project and says why', async () => {
    await setupHarness();
    const capture = TestBed.inject(CaptureService);
    expect(capture.open()).toBe(false);
    expect(TestBed.inject(Notifier).notices()[0]?.key).toBe('capture.needs-project');
  });

  it('creates nothing until the author types', async () => {
    const { api } = await setupHarness({ project: true });
    const capture = TestBed.inject(CaptureService);
    expect(capture.open()).toBe(true);
    await capture.close();
    expect(await api.inboxCount()).toBe(1);
  });

  it('creates the note on the first save, then updates the same note', async () => {
    const { api } = await setupHarness({ project: true });
    const capture = TestBed.inject(CaptureService);
    capture.open();
    capture.edit('Idea one');
    await vi.advanceTimersByTimeAsync(CAPTURE_SAVE_DELAY_MS);
    await capture.flush();
    const id = capture.noteId();
    expect(id).not.toBeNull();
    expect(await api.inboxCount()).toBe(2);
    capture.edit('Idea one, longer');
    await capture.flush();
    expect(capture.noteId()).toBe(id);
    expect((await api.getNote(id!)).body.trimEnd()).toBe('Idea one, longer');
    expect(await api.inboxCount()).toBe(2);
    expect(TestBed.inject(ProjectState).inboxCount()).toBe(2);
  });

  it('close writes what is pending and hides the overlay', async () => {
    const { api } = await setupHarness({ project: true });
    const capture = TestBed.inject(CaptureService);
    capture.open();
    capture.edit('Quick');
    await capture.close();
    expect(capture.isOpen()).toBe(false);
    expect((await api.getNote(capture.noteId()!)).body.trimEnd()).toBe('Quick');
  });

  it('each opening is a fresh blank page', async () => {
    await setupHarness({ project: true });
    const capture = TestBed.inject(CaptureService);
    capture.open();
    capture.edit('first');
    await capture.close();
    capture.open();
    expect(capture.body()).toBe('');
    expect(capture.noteId()).toBeNull();
  });
});
