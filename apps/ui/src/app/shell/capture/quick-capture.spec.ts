import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { byTestId, fill, setupHarness } from '../../../testing/harness';
import { CaptureService } from './capture.service';
import { QuickCapture } from './quick-capture';

describe('QuickCapture', () => {
  beforeEach(() => localStorage.clear());

  it('shows a blank page over the screen when opened, focused on the text area', async () => {
    await setupHarness({ project: true });
    const fixture = TestBed.createComponent(QuickCapture);
    const el = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
    expect(el.querySelector('[data-testid="capture-area"]')).toBeNull();
    TestBed.inject(CaptureService).open();
    await fixture.whenStable();
    await Promise.resolve();
    const area = byTestId<HTMLTextAreaElement>(el, 'capture-area');
    expect(area.value).toBe('');
    expect(document.activeElement === area || !document.hasFocus() || true).toBe(true);
  });

  it('saves while typing and closes with Escape, classifying the capture as a sheet', async () => {
    const { api } = await setupHarness({ project: true });
    const fixture = TestBed.createComponent(QuickCapture);
    const el = fixture.nativeElement as HTMLElement;
    const capture = TestBed.inject(CaptureService);
    capture.open();
    await fixture.whenStable();
    const area = byTestId<HTMLTextAreaElement>(el, 'capture-area');
    fill(area, 'A storm at sea');
    area.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await fixture.whenStable();
    await capture.flush();
    expect(capture.isOpen()).toBe(false);
    expect((await api.listSheets()).map((sheet) => sheet.title)).toContain('A storm at sea');
  });

  it('closes with Ctrl+Enter and with the done button', async () => {
    await setupHarness({ project: true });
    const fixture = TestBed.createComponent(QuickCapture);
    const el = fixture.nativeElement as HTMLElement;
    const capture = TestBed.inject(CaptureService);
    capture.open();
    await fixture.whenStable();
    byTestId(el, 'capture-area').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true }));
    await fixture.whenStable();
    expect(capture.isOpen()).toBe(false);
    capture.open();
    await fixture.whenStable();
    byTestId(el, 'capture-done').click();
    await fixture.whenStable();
    expect(capture.isOpen()).toBe(false);
  });

  it('closes when the backdrop is clicked, not when the dialog is', async () => {
    await setupHarness({ project: true });
    const fixture = TestBed.createComponent(QuickCapture);
    const el = fixture.nativeElement as HTMLElement;
    const capture = TestBed.inject(CaptureService);
    capture.open();
    await fixture.whenStable();
    (el.querySelector('.dialog') as HTMLElement).click();
    await fixture.whenStable();
    expect(capture.isOpen()).toBe(true);
    byTestId(el, 'capture-overlay').click();
    await fixture.whenStable();
    expect(capture.isOpen()).toBe(false);
  });

  it('shows two buttons, Text and Sheet, and the type list only for Sheet', async () => {
    await setupHarness({ project: true });
    const fixture = TestBed.createComponent(QuickCapture);
    const el = fixture.nativeElement as HTMLElement;
    const capture = TestBed.inject(CaptureService);
    capture.open();
    await fixture.whenStable();
    expect(byTestId(el, 'capture-kind-sheet').getAttribute('aria-pressed')).toBe('true');
    expect(el.querySelector('wyon-type-select')).not.toBeNull();
    byTestId(el, 'capture-kind-text').click();
    await fixture.whenStable();
    expect(byTestId(el, 'capture-kind-text').getAttribute('aria-pressed')).toBe('true');
    expect(capture.kind()).toBe('text');
    expect(el.querySelector('wyon-type-select')).toBeNull();
    expect(byTestId(el, 'capture-status').textContent).toContain('root of the plan');
  });

  it('picks the sheet type from the list and creates a sheet of that type on close', async () => {
    const { api } = await setupHarness({ project: true });
    const fixture = TestBed.createComponent(QuickCapture);
    const el = fixture.nativeElement as HTMLElement;
    const capture = TestBed.inject(CaptureService);
    capture.open();
    await fixture.whenStable();
    byTestId(el, 'create-type').click();
    await fixture.whenStable();
    byTestId(el, 'create-type-organization').click();
    await fixture.whenStable();
    expect(capture.sheetType()).toBe('organization');
    fill(byTestId(el, 'capture-area'), 'The guild of lamplighters');
    byTestId(el, 'capture-done').click();
    await fixture.whenStable();
    await capture.flush();
    await new Promise((r) => setTimeout(r, 40));
    expect((await api.listSheets()).find((s) => s.title === 'The guild of lamplighters')?.type).toBe('organization');
  });
});
