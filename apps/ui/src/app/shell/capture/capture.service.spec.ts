import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UiPrefs } from '../../core/settings/ui-prefs';
import { ProjectState } from '../../core/project/project-state';
import { Notifier } from '../../core/util/notifier';
import { setupHarness } from '../../../testing/harness';
import { CAPTURE_SAVE_DELAY_MS, CaptureService } from './capture.service';

describe('CaptureService', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  });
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

  it('close writes what is pending, hides the overlay and classifies the note as a sheet of the remembered type', async () => {
    const { api } = await setupHarness({ project: true });
    const capture = TestBed.inject(CaptureService);
    const before = await api.inboxCount();
    expect(capture.kind()).toBe('sheet');
    expect(capture.sheetType()).toBe('idea');
    capture.open();
    capture.edit('Quick');
    await capture.close();
    expect(capture.isOpen()).toBe(false);
    expect(await api.inboxCount()).toBe(before);
    const sheet = (await api.listSheets()).find((s) => s.title === 'Quick');
    expect(sheet?.type).toBe('idea');
    expect(capture.noteId()).toBeNull();
    expect(TestBed.inject(Notifier).notices().at(-1)?.key).toBe('capture.classified.sheet');
  });

  it('classifies as a sheet of the chosen type and remembers the choice', async () => {
    const { api } = await setupHarness({ project: true });
    const capture = TestBed.inject(CaptureService);
    capture.open();
    capture.setSheetType('place');
    capture.edit('The lighthouse');
    await capture.close();
    expect((await api.listSheets()).find((s) => s.title === 'The lighthouse')?.type).toBe('place');
    expect(TestBed.inject(UiPrefs).prefs().captureSheetType).toBe('place');
    TestBed.tick();
    TestBed.resetTestingModule();
    await setupHarness({ project: true });
    expect(TestBed.inject(CaptureService).sheetType()).toBe('place');
  });

  it('classifies as a text at the root of the plan', async () => {
    const { api } = await setupHarness({ project: true });
    const capture = TestBed.inject(CaptureService);
    const before = (await api.getPlan()).items.length;
    capture.open();
    capture.setKind('text');
    capture.edit('A first line\nand more words');
    await capture.close();
    const plan = await api.getPlan();
    expect(plan.items.length).toBe(before + 1);
    expect(plan.items.some((i) => i.kind === 'text' && i.title === 'A first line')).toBe(true);
    expect(TestBed.inject(UiPrefs).prefs().captureKind).toBe('text');
    expect(TestBed.inject(Notifier).notices().at(-1)?.key).toBe('capture.classified.text');
  });

  it('a blank page creates and classifies nothing', async () => {
    const { api } = await setupHarness({ project: true });
    const capture = TestBed.inject(CaptureService);
    const sheets = (await api.listSheets()).length;
    capture.open();
    await capture.close();
    capture.open();
    capture.edit('   ');
    await capture.close();
    expect((await api.listSheets()).length).toBe(sheets);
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
