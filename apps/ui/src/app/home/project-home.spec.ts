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

  it('shows the project settings block and the title follows a rename', async () => {
    await setupHarness({ project: true });
    const fixture = TestBed.createComponent(ProjectHome);
    await fixture.whenStable();
    await new Promise((r) => setTimeout(r, 25));
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="project-settings"]')).not.toBeNull();
    fill(byTestId(el, 'project-title'), 'Renamed', 'change');
    await new Promise((r) => setTimeout(r, 60));
    await fixture.whenStable();
    expect(textOf(el, 'h1')).toBe('Renamed');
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
