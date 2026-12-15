import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { ProjectState } from '../core/project/project-state';
import { allByTestId, byTestId, setupHarness } from '../../testing/harness';
import { Consistency } from './consistency';

async function render() {
  const h = await setupHarness({ project: true });
  const state = TestBed.inject(ProjectState);
  const create = async () => {
    const fixture = TestBed.createComponent(Consistency);
    await fixture.whenStable();
    await new Promise((r) => setTimeout(r, 10));
    return { fixture, el: fixture.nativeElement as HTMLElement };
  };
  return { ...h, state, create };
}

describe('Consistency', () => {
  it('says all is well on a consistent project', async () => {
    const { create } = await render();
    const { fixture, el } = await create();
    await fixture.whenStable();
    expect(byTestId(el, 'all-clear')).toBeTruthy();
    expect((byTestId(el, 'repair') as HTMLButtonElement).disabled).toBe(true);
  });

  it('lists problems with their kind, flags unreadable files, and links to the sheet', async () => {
    const { state, api, create } = await render();
    const sheet = (await api.listSheets())[0]!;
    const { fixture, el } = await create();
    state.report.set({
      ...state.report()!,
      unreadable: [{ path: 'fiches/x.md', reason: 'no id' }],
      problems: [
        { kind: 'missing-reverse', severity: 'warning', message: 'B does not link back', entityId: sheet.id, repairable: true },
        { kind: 'unreadable-file', severity: 'error', message: 'x.md cannot be used', path: 'fiches/x.md', repairable: false },
      ],
    });
    await fixture.whenStable();
    const rows = allByTestId(el, 'problem');
    expect(rows).toHaveLength(2);
    expect(rows[0]!.textContent).toContain('One-sided link');
    expect(rows[0]!.querySelector('a')?.getAttribute('href')).toContain(sheet.id);
    expect(rows[1]!.querySelector('a')).toBeNull();
    expect(byTestId(el, 'unreadable').textContent).toContain('fiches/x.md: no id');
    expect(byTestId(el, 'repair').textContent).toContain('Repair 1 problem');
  });

  it('ignores a problem for the session and brings it back on demand', async () => {
    const { state, create } = await render();
    const { fixture, el } = await create();
    state.report.set({ ...state.report()!, problems: [{ kind: 'broken-link', severity: 'warning', message: 'm', repairable: false }] });
    await fixture.whenStable();
    byTestId(el, 'problem-ignore').click();
    await fixture.whenStable();
    expect(el.querySelector('[data-testid="problem"]')).toBeNull();
    byTestId(el, 'show-ignored').click();
    await fixture.whenStable();
    expect(allByTestId(el, 'problem')).toHaveLength(1);
  });

  it('repairs through the core and re-checks', async () => {
    const { state, create } = await render();
    const { fixture, el } = await create();
    state.report.set({ ...state.report()!, problems: [{ kind: 'missing-reverse', severity: 'warning', message: 'm', repairable: true }] });
    await fixture.whenStable();
    // The project is consistent, so the real core has nothing to rewrite: the report is refreshed from it.
    byTestId(el, 'repair').click();
    await new Promise((r) => setTimeout(r, 30));
    await fixture.whenStable();
    expect(byTestId(el, 'repaired').textContent).toContain('No file rewritten');
    expect(state.problemCount()).toBe(0);
  });
});
