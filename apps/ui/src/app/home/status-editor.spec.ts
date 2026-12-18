import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { StatusStore } from '../core/project/status-store';
import { allByTestId, byTestId, chooseOption, fill, setupHarness } from '../../testing/harness';
import { StatusEditor } from './status-editor';

const wait = (ms = 25): Promise<void> => new Promise((r) => setTimeout(r, ms));

async function render() {
  const h = await setupHarness({ project: true });
  const fixture = TestBed.createComponent(StatusEditor);
  await fixture.whenStable();
  await wait();
  await fixture.whenStable();
  return { ...h, fixture, el: fixture.nativeElement as HTMLElement };
}

/** Types into a text field, then commits it as the browser does on blur. */
function type(el: HTMLElement, value: string): void {
  fill(el, value);
  fill(el, value, 'change');
}

const ids = (el: HTMLElement) => allByTestId<HTMLInputElement>(el, 'status-id').map((i) => i.value);

describe('StatusEditor', () => {
  it('lists the project statuses with their colour', async () => {
    const { el } = await render();
    expect(ids(el)).toEqual(['todo', 'done']);
    expect(allByTestId(el, 'status-color').map((t) => t.dataset['value'])).toEqual(['orange', 'green']);
  });

  it('adds a status with an automatic colour, then saves it in the project', async () => {
    const { api, fixture, el } = await render();
    byTestId(el, 'status-add').click();
    await fixture.whenStable();
    const rows = allByTestId<HTMLInputElement>(el, 'status-id');
    expect(allByTestId(el, 'status-color')[2]!.dataset['value']).toBe('blue');
    type(rows[2]!, 'review');
    await wait();
    await fixture.whenStable();
    expect((await api.getProjectSettings()).statuses).toEqual([
      { id: 'todo', color: 'orange' },
      { id: 'done', color: 'green' },
      { id: 'review', color: 'blue' },
    ]);
    expect(TestBed.inject(StatusStore).statuses().map((s) => s.id)).toEqual(['todo', 'done', 'review']);
    expect(allByTestId<HTMLInputElement>(el, 'status-id')[2]!.readOnly).toBe(true);
  });

  it('renames a status and changes its colour', async () => {
    const { api, fixture, el } = await render();
    type(allByTestId(el, 'status-name')[0]!, 'Backlog');
    await wait();
    await chooseOption(fixture, allByTestId(el, 'status-row')[1]!, 'status-color', 'purple');
    await wait();
    await fixture.whenStable();
    expect((await api.getProjectSettings()).statuses).toEqual([
      { id: 'todo', name: 'Backlog', color: 'orange' },
      { id: 'done', color: 'purple' },
    ]);
  });

  it('removes an unused status', async () => {
    const { api, fixture, el } = await render();
    allByTestId(el, 'status-remove')[1]!.click();
    await wait();
    await fixture.whenStable();
    expect((await api.getProjectSettings()).statuses.map((s) => s.id)).toEqual(['todo']);
  });

  it('refuses to remove a status still used by a sheet and says why', async () => {
    const { api, fixture, el } = await render();
    const [sheet] = await api.listSheets();
    await api.updateSheet(sheet!.id, { status: 'done' });
    allByTestId(el, 'status-remove')[1]!.click();
    await wait();
    await fixture.whenStable();
    expect(byTestId(el, 'status-error').textContent).toContain('done');
    expect(ids(el)).toEqual(['todo', 'done']);
    expect((await api.getProjectSettings()).statuses.map((s) => s.id)).toEqual(['todo', 'done']);
  });
});
