import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProjectState } from '../../core/project/project-state';
import { UiPrefs } from '../../core/settings/ui-prefs';
import { NOTICE_AUTO_DISMISS_MS, Notifier } from '../../core/util/notifier';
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
    const sheets = (await api.listSheets()).length;
    expect(capture.open()).toBe(true);
    await capture.close();
    expect(capture.noteId()).toBeNull();
    expect(await api.listSheets()).toHaveLength(sheets);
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
    expect((await api.getNote(id!)).body.trimEnd()).toBe('Idea one');
    capture.edit('Idea one, longer');
    await capture.flush();
    expect(capture.noteId()).toBe(id);
    expect((await api.getNote(id!)).body.trimEnd()).toBe('Idea one, longer');
  });

  it('close writes what is pending, hides the overlay and classifies the note as a sheet of the remembered type', async () => {
    const { api } = await setupHarness({ project: true });
    const capture = TestBed.inject(CaptureService);
    expect(capture.kind()).toBe('sheet');
    expect(capture.sheetType()).toBe('idea');
    capture.open();
    capture.edit('Quick');
    await capture.close();
    expect(capture.isOpen()).toBe(false);
    const sheet = (await api.listSheets()).find((s) => s.title === 'Quick');
    expect(sheet?.type).toBe('idea');
    expect(capture.noteId()).toBeNull();
    const notice = TestBed.inject(Notifier).notices().at(-1);
    expect(notice?.key).toBe('capture.classified.sheet');
    expect(notice?.link).toEqual({ labelKey: 'capture.open-sheet', url: `/bible/sheets/${sheet!.id}` });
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
    const notice = TestBed.inject(Notifier).notices().at(-1);
    expect(notice?.key).toBe('capture.classified.text');
    const created = plan.items.find((i) => i.kind === 'text' && i.title === 'A first line')!;
    expect(notice?.link).toEqual({ labelKey: 'capture.open-text', url: `/writing/${created.id}` });
  });

  it('refreshes the home counters after a sheet and after a text', async () => {
    await setupHarness({ project: true });
    const state = TestBed.inject(ProjectState);
    const capture = TestBed.inject(CaptureService);
    const sheets = state.report()!.sheets;
    const texts = state.report()!.texts;
    capture.open();
    capture.edit('A new sheet');
    await capture.close();
    expect(state.report()!.sheets).toBe(sheets + 1);
    capture.open();
    capture.setKind('text');
    capture.edit('A new text');
    await capture.close();
    expect(state.report()!.texts).toBe(texts + 1);
  });

  it('the notice after the classification goes away by itself after 10 seconds', async () => {
    await setupHarness({ project: true });
    const capture = TestBed.inject(CaptureService);
    capture.open();
    capture.edit('Short lived');
    await capture.close();
    const notifier = TestBed.inject(Notifier);
    expect(notifier.notices().some((n) => n.key === 'capture.classified.sheet')).toBe(true);
    await vi.advanceTimersByTimeAsync(NOTICE_AUTO_DISMISS_MS);
    expect(notifier.notices().some((n) => n.key === 'capture.classified.sheet')).toBe(false);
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

  it('classifies once when closing is requested twice in a row', async () => {
    const { api } = await setupHarness({ project: true });
    const capture = TestBed.inject(CaptureService);
    capture.open();
    capture.edit('Twice');
    await Promise.all([capture.close(), capture.close()]);
    expect((await api.listSheets()).filter((s) => s.title === 'Twice')).toHaveLength(1);
    expect(TestBed.inject(Notifier).notices().map((n) => n.key)).toEqual(['capture.classified.sheet']);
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
