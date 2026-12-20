import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { ProjectState } from '../core/project/project-state';
import { allByTestId, byTestId, setupHarness } from '../../testing/harness';
import { ConsistencyPanel } from './consistency-panel';

async function render() {
  const h = await setupHarness({ project: true });
  const state = TestBed.inject(ProjectState);
  const create = async () => {
    const fixture = TestBed.createComponent(ConsistencyPanel);
    await fixture.whenStable();
    await new Promise((r) => setTimeout(r, 10));
    return { fixture, el: fixture.nativeElement as HTMLElement };
  };
  return { ...h, state, create };
}

describe('ConsistencyPanel', () => {
  it('says all is well on a consistent project', async () => {
    const { create } = await render();
    const { fixture, el } = await create();
    await fixture.whenStable();
    expect(byTestId(el, 'all-clear')).toBeTruthy();
    expect(el.querySelector('[data-testid="repair"]')).toBeNull();
    expect(el.querySelector('[data-testid="problems-fold"]')).toBeNull();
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

  it('puts the section title above the framed block', async () => {
    const { create } = await render();
    const { el } = await create();
    const box = el.querySelector('[data-testid="consistency"] [wyon-card]')!;
    expect(el.querySelector('[data-testid="consistency"] > h2')?.textContent).toContain('Consistency');
    expect(box.querySelector('h2')).toBeNull();
    expect(box.querySelector('[data-testid="recheck"]')).not.toBeNull();
    expect(box.querySelector('[data-testid="all-clear"]')?.parentElement).toBe(box.querySelector('[data-testid="recheck"]')?.parentElement);
  });

  it('offers the actions of a problem as named icons with a hint on hover', async () => {
    const { state, api, create } = await render();
    const sheet = (await api.listSheets())[0]!;
    const { fixture, el } = await create();
    state.report.set({ ...state.report()!, problems: [{ kind: 'broken-link', severity: 'warning', message: 'm', entityId: sheet.id, repairable: false }] });
    await fixture.whenStable();
    for (const [id, label] of [['problem-open', 'Open the sheet'], ['problem-ignore', 'Ignore']] as const) {
      const action = byTestId(el, id);
      expect(action.getAttribute('aria-label')).toBe(label);
      expect(action.querySelector('svg[wyon-icon] path')?.getAttribute('d')).toBeTruthy();
      action.dispatchEvent(new MouseEvent('mouseenter'));
      await fixture.whenStable();
      expect(byTestId(el, 'problem-tooltip').textContent).toContain(label);
      action.dispatchEvent(new MouseEvent('mouseleave'));
      await fixture.whenStable();
      expect(el.querySelector('[data-testid="problem-tooltip"]')).toBeNull();
    }
  });

  it('says the problems in the interface language', async () => {
    const { state, create } = await render();
    const { fixture, el } = await create();
    const transloco = TestBed.inject(TranslocoService);
    await firstValueFrom(transloco.load('fr'));
    transloco.setActiveLang('fr');
    state.report.set({
      ...state.report()!,
      unreadable: [{ path: 'fiches/x.md', reason: 'no id' }],
      problems: [{ kind: 'invalid-value', severity: 'warning', message: 'docType: expected one of: a', code: 'invalid-value', params: { field: 'docType', reason: 'expected one of: a' }, repairable: false }],
    });
    await fixture.whenStable();
    expect(byTestId(el, 'problem').textContent).toContain('docType : valeurs possibles : a');
    expect(byTestId(el, 'unreadable').textContent).toContain('fiches/x.md: pas d’identifiant');
  });

  it('folds a long list to five problems until asked for all of them', async () => {
    const { state, create } = await render();
    const { fixture, el } = await create();
    const problems = Array.from({ length: 7 }, (_, i) => ({ kind: 'broken-link' as const, severity: 'warning' as const, message: `m${i}`, repairable: false }));
    state.report.set({ ...state.report()!, problems });
    await fixture.whenStable();
    expect(allByTestId(el, 'problem')).toHaveLength(5);
    expect(byTestId(el, 'problems-fold').textContent).toContain('Show all (7)');
    expect(byTestId(el, 'problems-fold').querySelector('svg[wyon-icon] path')?.getAttribute('d')).toBeTruthy();
    expect(byTestId(el, 'problems-fold').getAttribute('aria-expanded')).toBe('false');
    byTestId(el, 'problems-fold').click();
    await fixture.whenStable();
    expect(allByTestId(el, 'problem')).toHaveLength(7);
    byTestId(el, 'problems-fold').click();
    await fixture.whenStable();
    expect(allByTestId(el, 'problem')).toHaveLength(5);
  });
});
