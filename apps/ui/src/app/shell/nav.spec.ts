import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { ProjectState } from '../core/project/project-state';
import { allByTestId, byTestId, setupHarness } from '../../testing/harness';
import { CaptureService } from './capture/capture.service';
import { PaletteService } from './palette/palette.service';
import { Nav } from './nav';
import { CommandRegistry } from '../core/commands/command-registry';

describe('Nav', () => {
  it('shows only the spaces that work without a project', async () => {
    await setupHarness();
    TestBed.inject(CommandRegistry).init();
    const fixture = TestBed.createComponent(Nav);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="nav-welcome"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="nav-settings"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="nav-bible"]')).toBeNull();
    expect((byTestId(el, 'capture-button') as HTMLButtonElement).disabled).toBe(true);
  });

  it('shows every space of an open project, with no inbox space', async () => {
    await setupHarness({ project: true });
    TestBed.inject(CommandRegistry).init();
    const fixture = TestBed.createComponent(Nav);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    for (const id of ['welcome', 'home', 'bible', 'settings']) {
      expect(byTestId(el, `nav-${id}`)).toBeTruthy();
    }
    expect(el.querySelector('[data-testid="nav-inbox"]')).toBeNull();
    expect(el.querySelector('[data-testid="nav-consistency"]')).toBeNull();
    expect(el.querySelector('[data-testid="badge-home"]')).toBeNull();
  });

  it('lists the progress, feedback and export spaces, and leaves out the hidden versions space', async () => {
    await setupHarness({ project: true });
    TestBed.inject(CommandRegistry).init();
    const fixture = TestBed.createComponent(Nav);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    for (const id of ['progress', 'feedback', 'export', 'typography']) {
      expect(byTestId(el, `nav-${id}`), id).toBeTruthy();
    }
    expect(el.querySelector('[data-testid="nav-versions"]')).toBeNull();
    // still reachable from the palette
    expect(TestBed.inject(CommandRegistry).get('nav.versions')).toBeTruthy();
  });

  it('shows the consistency problem count as a discreet badge on the home entry', async () => {
    await setupHarness({ project: true });
    TestBed.inject(CommandRegistry).init();
    const state = TestBed.inject(ProjectState);
    // The in-memory core refuses to write an inconsistency, so the report is set as a hand edit would produce it.
    state.report.set({
      ...state.report()!,
      problems: [{ kind: 'broken-link', severity: 'warning', message: 'x', repairable: false }],
    });
    const fixture = TestBed.createComponent(Nav);
    await fixture.whenStable();
    expect(byTestId(fixture.nativeElement, 'badge-home').textContent?.trim()).toBe('1');
  });

  it('the always-visible buttons open capture and the palette', async () => {
    await setupHarness({ project: true });
    TestBed.inject(CommandRegistry).init();
    const fixture = TestBed.createComponent(Nav);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    byTestId(el, 'capture-button').click();
    byTestId(el, 'palette-button').click();
    expect(TestBed.inject(CaptureService).isOpen()).toBe(true);
    expect(TestBed.inject(PaletteService).isOpen()).toBe(true);
    expect(allByTestId(el, 'nav-bible')[0]?.getAttribute('href')).toContain('/bible');
  });

  it('shows the shortcut in force, including the author override', async () => {
    const { api } = await setupHarness({ project: true });
    await api.updateSettings({ shortcuts: { 'capture.open': 'Alt+C' } });
    const registry = TestBed.inject(CommandRegistry);
    registry.init();
    registry.setOverrides((await api.getSettings()).shortcuts);
    const fixture = TestBed.createComponent(Nav);
    await fixture.whenStable();
    expect(byTestId(fixture.nativeElement, 'capture-button').textContent).toContain('Alt+C');
  });

  it('groups the spaces under the Create and Exchange sections, the progress right under the home, and shows the project title', async () => {
    await setupHarness({ project: true });
    TestBed.inject(CommandRegistry).init();
    const fixture = TestBed.createComponent(Nav);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const sections = [...el.querySelectorAll('.nav-section')];
    const idsOf = (section: Element) => [...section.querySelectorAll('a')].map((a) => a.dataset['testid']);
    expect(sections.map(idsOf)).toEqual([
      ['nav-bible', 'nav-structure', 'nav-writing'],
      ['nav-export', 'nav-feedback'],
    ]);
    expect([...el.querySelectorAll('.nav > ul:not(.nav-footer) a')].map((a) => (a as HTMLElement).dataset['testid'])).toEqual(['nav-welcome', 'nav-home', 'nav-progress']);
    expect(byTestId(el, 'nav-group-create').textContent?.trim()).toBeTruthy();
    expect(byTestId(el, 'nav-project').textContent?.trim()).not.toBe('');
    // typography, the changelog and settings sit at the bottom
    expect([...el.querySelectorAll('.nav-footer a')].map((a) => (a as HTMLElement).dataset['testid'])).toEqual(['nav-typography', 'nav-changelog', 'nav-settings']);
    // every link has an icon
    expect(el.querySelectorAll('.nav a:not(.nav-icon) svg.nav-icon').length).toBe(el.querySelectorAll('.nav li > a').length);
  });

  it('shows no project title and no section without an open project', async () => {
    await setupHarness();
    TestBed.inject(CommandRegistry).init();
    const fixture = TestBed.createComponent(Nav);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="nav-project"]')).toBeNull();
    expect(el.querySelectorAll('.nav-section').length).toBe(0);
  });
});
