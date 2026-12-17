import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { ProjectState } from '../core/project/project-state';
import { byTestId, fill, setupHarness, textOf } from '../../testing/harness';
import { ProjectHome } from './project-home';

describe('ProjectHome', () => {
  it('shows the title and the counts, and no report banner when consistent', async () => {
    await setupHarness({ project: true });
    const fixture = TestBed.createComponent(ProjectHome);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(textOf(el, 'h1')).toBe('Demo project');
    expect(textOf(el, '[data-testid="stat-sheets"]')).toBe('4');
    expect(textOf(el, '[data-testid="stat-notes"]')).toBe('1');
    expect(el.querySelector('[data-testid="report-banner"]')).toBeNull();
  });

  it('agrees the stat labels with their count', async () => {
    await setupHarness({ project: true });
    const state = TestBed.inject(ProjectState);
    const fixture = TestBed.createComponent(ProjectHome);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const items = () => Array.from(el.querySelectorAll('[data-testid="stats"] li')).map((li) => li.textContent?.replace(/\s+/g, ' ').trim());
    expect(items()).toEqual(['4 sheets', expect.stringMatching(/^\d+ texts?$/), '1 note to sort']);
    state.report.set({ ...state.report()!, sheets: 1, texts: 0 });
    await fixture.whenStable();
    expect(items()[0]).toBe('1 sheet');
    expect(items()[1]).toBe('0 texts');
    state.report.set({ ...state.report()!, texts: 1 });
    await fixture.whenStable();
    expect(items()[1]).toBe('1 text');
  });

  it('shows the project settings block and the title follows a rename', async () => {
    await setupHarness({ project: true });
    const fixture = TestBed.createComponent(ProjectHome);
    await fixture.whenStable();
    await new Promise((r) => setTimeout(r, 25));
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const settings = el.querySelector('[data-testid="project-settings"]');
    expect(settings).not.toBeNull();
    const shortcuts = el.querySelector('a[href="/inbox"]')!;
    // The settings block is the last thing of the page, after the shortcuts.
    const page = el.querySelector('[data-testid="project-home"]')!;
    expect(page.lastElementChild).toBe(el.querySelector('[data-testid="home-settings"]'));
    expect(shortcuts.compareDocumentPosition(settings!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fill(byTestId(el, 'project-title'), 'Renamed', 'change');
    await new Promise((r) => setTimeout(r, 60));
    await fixture.whenStable();
    expect(textOf(el, 'h1')).toBe('Renamed');
  });

  it('shows the status editor in the project settings block', async () => {
    await setupHarness({ project: true });
    const fixture = TestBed.createComponent(ProjectHome);
    await fixture.whenStable();
    await new Promise((r) => setTimeout(r, 25));
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="home-settings"] [data-testid="status-editor"]')).not.toBeNull();
    expect(el.querySelectorAll('[data-testid="status-row"]').length).toBe(2);
  });

  it('shows the shortcuts as cards with an icon each', async () => {
    await setupHarness({ project: true });
    const fixture = TestBed.createComponent(ProjectHome);
    await fixture.whenStable();
    const cards = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('[data-testid="shortcuts"] a.shortcut-card'));
    expect(cards.map((c) => c.getAttribute('href'))).toEqual(['/inbox', '/bible', '/bible/map', '/consistency']);
    for (const card of cards) {
      expect(card.querySelector('svg path')?.getAttribute('d')).toBeTruthy();
    }
  });

  it('shows the opening report without blocking, and lets the author skip it', async () => {
    await setupHarness({ project: true });
    const state = TestBed.inject(ProjectState);
    state.report.set({
      ...state.report()!,
      problems: [
        { kind: 'missing-reverse', severity: 'warning', message: 'm', repairable: true },
        { kind: 'broken-link', severity: 'warning', message: 'n', repairable: false },
      ],
    });
    const fixture = TestBed.createComponent(ProjectHome);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(textOf(el, '[data-testid="report-banner"]')).toContain('2 consistency problems');
    byTestId(el, 'report-dismiss').click();
    await fixture.whenStable();
    expect(el.querySelector('[data-testid="report-banner"]')).toBeNull();
    expect(state.isOpen()).toBe(true);
  });
});
