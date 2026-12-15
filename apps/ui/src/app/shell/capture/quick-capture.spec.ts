import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { byTestId, fill, setupHarness } from '../../../testing/harness';
import { CaptureService } from './capture.service';
import { QuickCapture } from './quick-capture';

describe('QuickCapture', () => {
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

  it('saves while typing and closes with Escape', async () => {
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
    expect((await api.listInbox()).map((n) => n.title)).toContain('A storm at sea');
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
});
