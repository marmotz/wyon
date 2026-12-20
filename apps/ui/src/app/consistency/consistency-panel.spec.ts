import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import type { Problem } from '@wyon/core';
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
    await fixture.whenStable();
    byTestId(el, 'repair-apply').click();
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

  async function broken() {
    const h = await render();
    const problem = (p: Partial<Problem>): Problem => ({ kind: 'broken-link', severity: 'warning', message: 'm', repairable: false, ...p });
    const fix = vi.spyOn(h.api, 'fixProblem').mockResolvedValue({ filesRewritten: 1 });
    const { fixture, el } = await h.create();
    const show = async (p: Partial<Problem>) => {
      h.state.report.set({ ...h.state.report()!, problems: [problem(p)] });
      await fixture.whenStable();
    };
    const settle = async () => {
      await new Promise((r) => setTimeout(r, 20));
      await fixture.whenStable();
    };
    return { el, fix, show, settle };
  }

  it('offers no repair for a problem without one', async () => {
    const { el, show } = await broken();
    await show({});
    expect(el.querySelector('[data-testid="problem-fix"]')).toBeNull();
  });

  it('repairs at once what needs no decision', async () => {
    const { el, fix, show, settle } = await broken();
    await show({ kind: 'self-link', fix: 'auto' });
    byTestId(el, 'problem-fix').click();
    await settle();
    expect(fix).toHaveBeenCalledWith(expect.objectContaining({ kind: 'self-link' }), undefined);
  });

  it('asks before a repair that removes something', async () => {
    const { el, fix, show, settle } = await broken();
    await show({ fix: 'confirm' });
    byTestId(el, 'problem-fix').click();
    await settle();
    expect(fix).not.toHaveBeenCalled();
    expect(el.querySelector('.delete-message')?.textContent).toContain('The link will be removed');
    byTestId(el, 'fix-confirm').click();
    await settle();
    expect(fix).toHaveBeenCalledOnce();
  });

  it('offers the choices of a repair that needs one', async () => {
    const { el, fix, show, settle } = await broken();
    await show({ kind: 'duplicate-id', fix: 'choice', choices: [{ value: '0', params: { name: 'Marie', path: 'fiches/a.md' } }, { value: '1', params: { name: 'Paul', path: 'fiches/b.md' } }] });
    byTestId(el, 'problem-fix').click();
    await settle();
    expect(allByTestId(el, 'fix-choice')[1]!.textContent).toContain('Keep the identifier for Paul (fiches/b.md)');
    allByTestId(el, 'fix-choice')[1]!.click();
    await settle();
    expect(fix).toHaveBeenCalledWith(expect.objectContaining({ kind: 'duplicate-id' }), '1');
    expect(el.querySelector('[data-testid="fix-choices"]')).toBeNull();
  });

  it('names the sheet a problem is about', async () => {
    const { state, create } = await render();
    const { fixture, el } = await create();
    state.report.set({
      ...state.report()!,
      problems: [{ kind: 'unknown-type', severity: 'warning', message: 'm', code: 'unknown-type', params: { type: 'dragon', subject: 'Marie' }, repairable: false }],
    });
    await fixture.whenStable();
    expect(byTestId(el, 'problem').textContent).toContain('“Marie”: unknown sheet type "dragon"');
  });

  it('lists what the one-click repair will do, with advice, and leaves out choices and a newer format', async () => {
    const { state, api, create } = await render();
    const repair = vi.spyOn(api, 'repair').mockResolvedValue({ filesRewritten: 2 });
    const { fixture, el } = await create();
    const problem = (p: Partial<Problem>): Problem => ({ kind: 'broken-link', severity: 'warning', message: 'm', repairable: true, fix: 'confirm', ...p });
    const link = problem({});
    state.report.set({
      ...state.report()!,
      problems: [link, problem({ kind: 'format-newer', repairable: false }), problem({ kind: 'duplicate-id', fix: 'choice', repairable: false })],
    });
    await fixture.whenStable();
    expect(byTestId(el, 'repair').textContent).toContain('Repair 1 problem');
    byTestId(el, 'repair').click();
    await fixture.whenStable();
    expect(repair).not.toHaveBeenCalled();
    expect(allByTestId(el, 'planned-fix').map((li) => li.querySelector('strong')?.textContent?.trim())).toEqual(['Remove the link']);
    const advice = byTestId(el, 'repair-advice').textContent;
    expect(advice).toContain('newer WYON');
    expect(advice).toContain('1 problem needs your choice');
    byTestId(el, 'repair-apply').click();
    await fixture.whenStable();
    expect(repair).toHaveBeenCalledWith([link]);
    expect(el.querySelector('[data-testid="repair-plan"]')).toBeNull();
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
