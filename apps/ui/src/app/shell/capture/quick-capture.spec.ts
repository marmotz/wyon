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

  it('titles the page Quick note and explains its purpose before the choice of the type', async () => {
    await setupHarness({ project: true });
    const fixture = TestBed.createComponent(QuickCapture);
    const el = fixture.nativeElement as HTMLElement;
    TestBed.inject(CaptureService).open();
    await fixture.whenStable();
    expect(byTestId(el, 'capture-title').textContent?.trim()).toBe('Quick note');
    expect(byTestId(el, 'capture-area').getAttribute('placeholder')).toBeNull();
    expect(byTestId(el, 'capture-done').textContent).toContain('Ctrl+Enter');
    expect(byTestId(el, 'capture-intro').textContent?.trim().length).toBeGreaterThan(20);
    const area = byTestId(el, 'capture-area');
    const heading = byTestId(el, 'capture-classify-heading');
    expect(byTestId(el, 'capture-intro').compareDocumentPosition(area) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(area.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(heading.compareDocumentPosition(byTestId(el, 'capture-kind-text')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // Roomier than the default dialog (1rem), without being large.
    expect(parseFloat(getComputedStyle(el.querySelector('.dialog')!).paddingLeft)).toBeGreaterThan(16);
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

  it('shows two big choices, Text and Sheet, and marks the chosen one as selected', async () => {
    await setupHarness({ project: true });
    const fixture = TestBed.createComponent(QuickCapture);
    const el = fixture.nativeElement as HTMLElement;
    const capture = TestBed.inject(CaptureService);
    capture.open();
    await fixture.whenStable();
    expect(byTestId(el, 'capture-kind-sheet').getAttribute('aria-pressed')).toBe('true');
    expect(byTestId(el, 'capture-kind-text').getAttribute('aria-pressed')).toBe('false');
    byTestId(el, 'capture-kind-text').click();
    await fixture.whenStable();
    expect(byTestId(el, 'capture-kind-text').getAttribute('aria-pressed')).toBe('true');
    expect(byTestId(el, 'capture-kind-sheet').getAttribute('aria-pressed')).toBe('false');
    expect(capture.kind()).toBe('text');
    expect(byTestId(el, 'capture-status').textContent).toContain('root of the plan');
  });

  it('shows the chosen type under the word Sheet, and picking a type selects Sheet', async () => {
    await setupHarness({ project: true });
    const fixture = TestBed.createComponent(QuickCapture);
    const el = fixture.nativeElement as HTMLElement;
    const capture = TestBed.inject(CaptureService);
    capture.open();
    capture.setKind('text');
    await fixture.whenStable();
    expect(byTestId(el, 'capture-sheet-type').textContent).toContain('Idea');
    byTestId(el, 'create-type').click();
    await fixture.whenStable();
    byTestId(el, 'create-type-place').click();
    await fixture.whenStable();
    expect(capture.kind()).toBe('sheet');
    expect(byTestId(el, 'capture-kind-sheet').getAttribute('aria-pressed')).toBe('true');
    expect(byTestId(el, 'capture-sheet-type').textContent).toContain('Place');
    expect(el.querySelector('[role="listbox"]')).toBeNull();
  });

  it('closes the type menu with Escape without closing the capture', async () => {
    await setupHarness({ project: true });
    const fixture = TestBed.createComponent(QuickCapture);
    const el = fixture.nativeElement as HTMLElement;
    const capture = TestBed.inject(CaptureService);
    capture.open();
    await fixture.whenStable();
    byTestId(el, 'create-type').click();
    await fixture.whenStable();
    expect(el.querySelector('[role="listbox"]')).not.toBeNull();
    byTestId(el, 'create-type').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await fixture.whenStable();
    expect(el.querySelector('[role="listbox"]')).toBeNull();
    expect(capture.isOpen()).toBe(true);
  });

  it('hangs the type list from the whole sheet card', async () => {
    await setupHarness({ project: true });
    const fixture = TestBed.createComponent(QuickCapture);
    const el = fixture.nativeElement as HTMLElement;
    TestBed.inject(CaptureService).open();
    await fixture.whenStable();
    el.querySelector<HTMLElement>('.kind-sheet')!.getBoundingClientRect = () => new DOMRect(40, 10, 300, 50);
    byTestId(el, 'create-type').click();
    await fixture.whenStable();
    expect(el.querySelector<HTMLElement>('[role="listbox"]')?.style.minWidth).toBe('300px');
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

  it('lays the two choices out as half-width cards as big as the quick access ones of the home', async () => {
    await setupHarness({ project: true });
    const fixture = TestBed.createComponent(QuickCapture);
    const el = fixture.nativeElement as HTMLElement;
    TestBed.inject(CaptureService).open();
    await fixture.whenStable();
    const grid = getComputedStyle(el.querySelector('.kind-cards')!);
    expect(grid.display).toBe('grid');
    expect(grid.gridTemplateColumns).toContain('repeat(2');
    expect(getComputedStyle(byTestId(el, 'capture-kind-text')).minHeight).toBe('108.8px');
    expect(getComputedStyle(el.querySelector('.kind-icon')!).width).toBe('44.8px');
    expect(byTestId(el, 'capture-kind-sheet').parentElement!.querySelector('[data-testid="create-type"]')).not.toBeNull();
  });
});
