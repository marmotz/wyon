import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { ProjectState } from '../core/project/project-state';
import { byTestId, fill, setupHarness, textOf } from '../../testing/harness';
import { ProjectHome } from './project-home';

describe('ProjectHome', () => {
  it('shows the title and the counts, and reports no problem when consistent', async () => {
    await setupHarness({ project: true });
    const fixture = TestBed.createComponent(ProjectHome);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(textOf(el, 'h1')).toBe('Demo project');
    expect(textOf(el, '[data-testid="stat-sheets"]')).toBe('4');
    expect(el.querySelector('[data-testid="stat-notes"]')).toBeNull();
    expect(el.querySelector('[data-testid="consistency"] [data-testid="all-clear"]')).not.toBeNull();
  });

  it('agrees the stat labels with their count', async () => {
    await setupHarness({ project: true });
    const state = TestBed.inject(ProjectState);
    const fixture = TestBed.createComponent(ProjectHome);
    await fixture.whenStable();
    await new Promise((r) => setTimeout(r, 25));
    const el = fixture.nativeElement as HTMLElement;
    const items = () => Array.from(el.querySelectorAll('[data-testid="stats"] li')).map((li) => li.textContent?.replace(/\s+/g, ' ').trim());
    expect(items()).toEqual(['4 sheets', expect.stringMatching(/^\d+ texts?$/)]);
    state.report.set({ ...state.report()!, sheets: 1, texts: 0 });
    await fixture.whenStable();
    expect(items()[0]).toBe('1 sheet');
    expect(items()[1]).toBe('0 texts');
    state.report.set({ ...state.report()!, texts: 1 });
    await fixture.whenStable();
    expect(items()[1]).toBe('1 text');
    expect(el.querySelectorAll('[data-testid="stats"] li[wyon-card][data-variant="plain"]')).toHaveLength(2);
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
    const shortcuts = el.querySelector('a[href="/bible"]')!;
    // The settings block is the last thing of the page, after the shortcuts.
    const page = el.querySelector('[data-testid="project-home"]')!;
    expect(page.lastElementChild).toBe(el.querySelector('[data-testid="home-settings"]'));
    expect(shortcuts.compareDocumentPosition(settings!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const consistency = el.querySelector('[data-testid="consistency"]')!;
    expect(shortcuts.compareDocumentPosition(consistency) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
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

  it('keeps the project settings folded until the title is clicked', async () => {
    await setupHarness({ project: true });
    const fixture = TestBed.createComponent(ProjectHome);
    await fixture.whenStable();
    await new Promise((r) => setTimeout(r, 25));
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const details = el.querySelector('details[data-testid="home-settings"]') as HTMLDetailsElement;
    expect(details.open).toBe(false);
    expect(el.querySelector('[data-testid="home-settings-icon"] path')?.getAttribute('d')).toBeTruthy();
    byTestId(el, 'home-settings-toggle').click();
    expect(details.open).toBe(true);
  });

  it('shows the shortcuts as cards with an icon each', async () => {
    await setupHarness({ project: true });
    const fixture = TestBed.createComponent(ProjectHome);
    await fixture.whenStable();
    const cards = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('[data-testid="shortcuts"] a.shortcut-card'));
    expect(cards.map((c) => c.getAttribute('href'))).toEqual(['/bible', '/bible/map', '/progress']);
    for (const card of cards) {
      expect(card.querySelector('svg path')?.getAttribute('d')).toBeTruthy();
    }
  });

  it('centres the project title and the quick access title, and stacks the shortcuts in one centred column, half the page wide', async () => {
    await setupHarness({ project: true });
    const fixture = TestBed.createComponent(ProjectHome);
    await fixture.whenStable();
    const container = (fixture.nativeElement as HTMLElement).querySelector('[data-testid="shortcuts"]')!;
    const style = getComputedStyle(container);
    expect(style.flexDirection).toBe('column');
    expect(style.width).toBe('50%');
    expect(style.marginLeft).toBe('auto');
    expect(style.marginRight).toBe('auto');
    expect(getComputedStyle((fixture.nativeElement as HTMLElement).querySelector('[data-testid="shortcuts-title"]')!).textAlign).toBe('center');
    expect(getComputedStyle((fixture.nativeElement as HTMLElement).querySelector('h1')!).textAlign).toBe('center');
  });

  it('tells where the AI skills are, after the shortcuts and outside the settings', async () => {
    await setupHarness({ project: true });
    const fixture = TestBed.createComponent(ProjectHome);
    await fixture.whenStable();
    await new Promise((r) => setTimeout(r, 25));
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const notice = el.querySelector('div[wyon-callout][data-testid="ai-skills"]')!;
    expect(notice.textContent).toContain('.agents/skills/');
    expect(notice.textContent).toContain('WYON overwrites them');
    expect(notice.textContent).toContain('check the chronology');
    expect(notice.closest('details')).toBeNull();
    const shortcuts = el.querySelector('[data-testid="shortcuts"]')!;
    expect(shortcuts.compareDocumentPosition(notice) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('lists the consistency problems on the page, without blocking', async () => {
    await setupHarness({ project: true });
    const state = TestBed.inject(ProjectState);
    const fixture = TestBed.createComponent(ProjectHome);
    await fixture.whenStable();
    await new Promise((r) => setTimeout(r, 25));
    state.report.set({
      ...state.report()!,
      problems: [
        { kind: 'missing-reverse', severity: 'warning', message: 'm', repairable: true },
        { kind: 'broken-link', severity: 'warning', message: 'n', repairable: false },
      ],
    });
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('[data-testid="consistency"] [data-testid="problem"]')).toHaveLength(2);
    expect(state.isOpen()).toBe(true);
  });
});
