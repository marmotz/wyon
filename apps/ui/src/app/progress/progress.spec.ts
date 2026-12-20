import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { ProjectState } from '../core/project/project-state';
import { allByTestId, byTestId, fill, setupHarness, textOf } from '../../testing/harness';
import { Progress, parseGoal } from './progress';

const wait = (ms = 25): Promise<void> => new Promise((r) => setTimeout(r, ms));

async function render() {
  const h = await setupHarness({ project: true });
  const texts = await h.api.listTexts();
  const fixture = TestBed.createComponent(Progress);
  await fixture.whenStable();
  await wait();
  await fixture.whenStable();
  const reload = async (): Promise<void> => {
    await wait();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  return { ...h, fixture, el: fixture.nativeElement as HTMLElement, text: texts[0]!, reload };
}

describe('parseGoal', () => {
  it('reads positive whole numbers, empty as null and anything else as NaN', () => {
    expect(parseGoal(' 500 ')).toBe(500);
    expect(parseGoal('')).toBeNull();
    expect(parseGoal('0')).toBeNaN();
    expect(parseGoal('-3')).toBeNaN();
    expect(parseGoal('1.5')).toBeNaN();
    expect(parseGoal('abc')).toBeNaN();
  });
});

describe('Progress', () => {
  it('shows the counters and the plan with the words of each text', async () => {
    const { el, text } = await render();
    expect(textOf(el, '[data-testid="total-words"]')).toBe('8');
    const row = allByTestId(el, 'progress-row').find((r) => r.dataset['id'] === text.id)!;
    expect(row.textContent).toContain('Chapter 1');
    expect(textOf(row, '[data-testid="row-words"]')).toBe('8');
  });

  it('counts what was written today, net of deletions, and starts a streak', async () => {
    const { api, text, reload, el } = await render();
    await api.saveText(text.id, 'The rain had not stopped for three days. And then it did.');
    TestBed.inject(ProjectState).touch();
    await reload();
    // the 8 words of the demo text were written today too
    expect(textOf(el, '[data-testid="today-net"]')).toBe('12');
    expect(textOf(el, '[data-testid="streak-current"]')).toBe('1');
    expect(el.querySelectorAll('[data-testid="calendar-cell"][data-level="4"]').length).toBe(1);
  });

  it('sets, shows and clears the goals without any penalty', async () => {
    const { api, el, reload } = await render();
    expect(el.querySelector('[data-testid="gauge-daily"]')).toBeNull();
    fill(byTestId(el, 'goal-daily'), '300');
    fill(byTestId(el, 'goal-project'), '80000');
    fill(byTestId(el, 'goal-date'), '2027-06-01');
    byTestId(el, 'goals-form').dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    await reload();
    expect(await api.getProgressGoals()).toMatchObject({ daily: 300, project: { words: 80000, date: '2027-06-01' } });
    expect(textOf(el, '[data-testid="gauge-daily"]')).toContain('8 / 300');
    expect(textOf(el, '[data-testid="project-due"]')).toContain('1 Jun 2027');
    fill(byTestId(el, 'goal-date'), '');
    byTestId(el, 'goals-form').dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    await reload();
    expect(textOf(el, '[data-testid="gauge-daily"]')).toContain('8 / 300');
    fill(byTestId(el, 'goal-daily'), '');
    byTestId(el, 'goals-form').dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    await reload();
    expect((await api.getProgressGoals()).daily).toBeUndefined();
    expect(el.querySelector('[data-testid="gauge-daily"]')).toBeNull();
  });

  it('refuses a project date that is not a full day', async () => {
    const { api, el, fixture } = await render();
    fill(byTestId(el, 'goal-project'), '80000');
    fill(byTestId(el, 'goal-date'), '2027-06');
    byTestId(el, 'goals-form').dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    await wait();
    fixture.detectChanges();
    expect(textOf(el, '[data-testid="goals-invalid"]')).toContain('day, a month and a year');
    expect((await api.getProgressGoals()).project).toBeUndefined();
  });

  it('refuses a goal that is not a whole number of words', async () => {
    const { api, el, fixture } = await render();
    fill(byTestId(el, 'goal-daily'), '-4');
    byTestId(el, 'goals-form').dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    await wait();
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="goals-invalid"]')).not.toBeNull();
    expect((await api.getProgressGoals()).daily).toBeUndefined();
  });

  it('follows the deadline until the author types another daily goal, and warns when it is too low', async () => {
    const { api, el, reload, fixture } = await render();
    const save = async () => {
      field().dispatchEvent(new Event('blur')); // as a browser does when leaving the field
      byTestId(el, 'goals-form').dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
      await reload();
    };
    const field = () => byTestId<HTMLInputElement>(el, 'goal-daily');
    const box = () => field().closest('[wyon-field]')!;
    fill(byTestId(el, 'goal-project'), '80000');
    fill(byTestId(el, 'goal-date'), '2999-01-01');
    await save();
    const computed = field().value;
    expect(field().disabled).toBe(false);
    expect(Number(computed)).toBeGreaterThan(0);
    expect(box().textContent).toContain('Worked out from the project deadline');

    fill(field(), computed);
    await save();
    expect((await api.getProgressGoals()).daily).toBeUndefined();

    fill(byTestId(el, 'goal-project'), '90000000');
    await save();
    expect(Number(field().value)).toBeGreaterThan(Number(computed)); // still automatic

    fill(field(), '1');
    fixture.detectChanges();
    expect(box().classList).toContain('invalid');
    expect(box().textContent).toContain('Below the goal');
    await save();
    expect((await api.getProgressGoals()).daily).toBe(1);

    fill(field(), '');
    await save();
    expect((await api.getProgressGoals()).daily).toBeUndefined();
    expect(box().classList).not.toContain('invalid');
    expect(Number(field().value)).toBeGreaterThan(1);
  });

  it('sets a target length on a text outside the plan', async () => {
    const { api, el, text, reload } = await render();
    await api.detachText(text.id);
    TestBed.inject(ProjectState).touch();
    await reload();
    const row = () => allByTestId(el, 'progress-row').find((r) => r.dataset['id'] === text.id)!;
    fill(row().querySelector('[data-testid="node-goal"]')!, '100', 'change');
    await reload();
    expect((await api.getProgressGoals()).texts[text.id]).toBe(100);
    expect(textOf(row(), '[data-testid="row-goal"]')).toContain('8 / 100');
  });

  it('hides the streak and keeps the preference when the author turns it off', async () => {
    const { api, el, reload } = await render();
    expect(el.querySelector('[data-testid="streak-current"]')).not.toBeNull();
    byTestId<HTMLInputElement>(el, 'show-streak').click();
    byTestId(el, 'goals-form').dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    await reload();
    expect((await api.getProgressGoals()).display.streak).toBe(false);
    expect(el.querySelector('[data-testid="streak-current"]')).toBeNull();
  });

  it('sets a target length on a text and on a section', async () => {
    const { api, el, text, reload } = await render();
    const section = await api.createSection({ title: 'Part' });
    await api.movePlanNode(text.id, { parentId: section.id });
    TestBed.inject(ProjectState).touch();
    await reload();
    const rows = allByTestId(el, 'progress-row');
    const textRow = rows.find((r) => r.dataset['id'] === text.id)!;
    fill(textRow.querySelector('[data-testid="node-goal"]')!, '100', 'change');
    await reload();
    fill(allByTestId(el, 'progress-row').find((r) => r.dataset['id'] === section.id)!.querySelector('[data-testid="node-goal"]')!, '200', 'change');
    await reload();
    expect(await api.getProgressGoals()).toMatchObject({ texts: { [text.id]: 100 }, sections: { [section.id]: 200 } });
    const after = allByTestId(el, 'progress-row').find((r) => r.dataset['id'] === text.id)!;
    expect(textOf(after, '[data-testid="row-goal"]')).toContain('8 / 100');
  });

  it('tells the hovered day of the calendar at once, in the interface language', async () => {
    const { el, fixture } = await render();
    const today = el.querySelector<HTMLElement>('[data-testid="calendar-cell"][data-level="4"]')!;
    today.dispatchEvent(new Event('pointerenter'));
    fixture.detectChanges();
    const hint = textOf(el, '[data-testid="calendar-tooltip"]');
    expect(hint).toContain('8 words');
    expect(hint).toContain(new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium' }).format(new Date(`${today.dataset['date']}T12:00:00`)));
    expect(hint).not.toContain(today.dataset['date']!);
    today.dispatchEvent(new Event('pointerleave'));
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="calendar-tooltip"]')).toBeNull();
  });

  it('folds and unfolds the sections of the plan', async () => {
    const { api, el, text, reload, fixture } = await render();
    const section = await api.createSection({ title: 'Part' });
    await api.movePlanNode(text.id, { parentId: section.id });
    TestBed.inject(ProjectState).touch();
    await reload();
    const shown = () => allByTestId(el, 'progress-row').map((r) => r.dataset['id']);
    byTestId(el, 'progress-fold').click();
    fixture.detectChanges();
    expect(shown()).not.toContain(text.id);
    byTestId(el, 'progress-toggle-all').click();
    fixture.detectChanges();
    expect(shown()).toContain(text.id);
  });

  it('counts the texts by status, with the names the author chose', async () => {
    const { api, el, text, reload } = await render();
    await api.updateText(text.id, { status: 'done' });
    TestBed.inject(ProjectState).touch();
    await reload();
    const chips = allByTestId(el, 'status-breakdown')[0]!.textContent!.replace(/\s+/g, ' ');
    expect(chips).toContain('Done: 1 / 1');
    expect(chips).toContain('To do: 0 / 1');
  });

  it('colours the status chips with the hue of the project status, and leaves "no status" neutral', async () => {
    const { api, el, text, reload } = await render();
    await api.updateProjectSettings({ statuses: [{ id: 'todo', color: 'orange' }, { id: 'done', color: 'teal' }] });
    await api.updateText(text.id, { status: 'done' });
    TestBed.inject(ProjectState).touch();
    await reload();
    await reload();
    const chip = (id: string) => el.querySelector<HTMLElement>(`[data-testid="status-breakdown"] [data-status="${id}"]`)!;
    expect(chip('done').dataset['color']).toBe('teal');
    expect(chip('todo').dataset['color']).toBe('orange');
    expect(chip('done').classList.contains('status')).toBe(true);
    const row = allByTestId(el, 'progress-row').find((r) => r.dataset['id'] === text.id)!;
    expect(row.querySelector<HTMLElement>('.chip.status')!.dataset['color']).toBe('teal');
  });

  it('reads the status names from the project, not from the app settings', async () => {
    const { api, el, text, reload } = await render();
    await api.updateProjectSettings({ statuses: [{ id: 'todo', color: 'orange' }, { id: 'done', name: 'Finished', color: 'green' }] });
    await api.updateText(text.id, { status: 'done' });
    TestBed.inject(ProjectState).touch();
    await reload();
    await reload();
    const chips = allByTestId(el, 'status-breakdown')[0]!.textContent!.replace(/\s+/g, ' ');
    expect(chips).toContain('Finished: 1 / 1');
  });
});
