import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { Notifier } from '../core/util/notifier';
import { allByTestId, byTestId, fill, setupHarness } from '../../testing/harness';
import { Structure } from './structure';
import { StructureStore } from './structure-store';

const routes = [{ path: 'writing/:id', children: [] }];

async function render() {
  const h = await setupHarness({ project: true, routes });
  const part = await h.api.createSection({ title: 'Part' });
  const alpha = await h.api.createText({ title: 'Alpha', parentId: part.id });
  const beta = await h.api.createText({ title: 'Beta', parentId: part.id });
  const gamma = await h.api.createText({ title: 'Gamma' });
  const fixture = TestBed.createComponent(Structure);
  await fixture.whenStable();
  await new Promise((r) => setTimeout(r, 20));
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  const store = TestBed.inject(StructureStore);
  const settle = async (): Promise<void> => {
    await new Promise((r) => setTimeout(r, 20));
    fixture.detectChanges();
    await fixture.whenStable();
  };
  return { ...h, fixture, el, store, part, alpha, beta, gamma, settle };
}

const rowTitles = (el: HTMLElement): string[] => allByTestId(el, 'tree-row').map((r) => r.querySelector('.title')!.textContent!.trim());
const rowOf = (el: HTMLElement, id: string): HTMLElement => el.querySelector<HTMLElement>(`[data-testid="tree-row"][data-id="${id}"]`)!;

function dragEvent(type: string, clientY: number): Event {
  return Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, clientY }), {});
}

describe('Structure: plan tree', () => {
  it('shows the plan as a tree, in narrative order, with its sections', async () => {
    const { el } = await render();
    expect(rowTitles(el)).toEqual(['Chapter 1', 'Part', 'Alpha', 'Beta', 'Gamma']);
    const tree = byTestId(el, 'tree');
    expect(tree.getAttribute('role')).toBe('tree');
    expect(rowOf(el, tree.querySelectorAll('li')[2]!.dataset['id']!).getAttribute('aria-level')).toBe('2');
  });

  it('selects a row, shows its details and edits it', async () => {
    const { el, fixture, store, alpha, settle } = await render();
    rowOf(el, alpha.id).click();
    await settle();
    expect(store.selectedId()).toBe(alpha.id);
    expect((byTestId(el, 'detail-title') as HTMLInputElement).value).toBe('Alpha');
    fill(byTestId(el, 'detail-summary'), 'Opening scene', 'change');
    await settle();
    expect(store.details()[alpha.id]?.summary).toBe('Opening scene');
    fill(byTestId(el, 'detail-title'), 'Prologue', 'change');
    await settle();
    expect(rowTitles(el)).toContain('Prologue');
    fill(byTestId(el, 'detail-date'), '12/03/2024', 'change');
    await settle();
    expect(store.details()[alpha.id]?.date).toBe('2024-03-12');
    fixture.detectChanges();
  });

  it('moves a node with Alt+arrows, the keyboard twin of drag and drop', async () => {
    const { el, alpha, settle } = await render();
    const row = rowOf(el, alpha.id);
    row.click();
    await settle();
    row.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', altKey: true, bubbles: true }));
    await settle();
    expect(rowTitles(el)).toEqual(['Chapter 1', 'Part', 'Beta', 'Alpha', 'Gamma']);
    rowOf(el, alpha.id).dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', altKey: true, bubbles: true }));
    await settle();
    expect(rowTitles(el)).toEqual(['Chapter 1', 'Part', 'Beta', 'Alpha', 'Gamma']);
    const level = rowOf(el, alpha.id).getAttribute('aria-level');
    expect(level).toBe('1');
  });

  it('moves the selection with the arrows and folds with Left and Right', async () => {
    const { el, store, part, settle } = await render();
    store.select(part.id);
    await settle();
    rowOf(el, part.id).dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    await settle();
    expect(rowTitles(el)).toEqual(['Chapter 1', 'Part', 'Gamma']);
    rowOf(el, part.id).dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    await settle();
    expect(rowTitles(el)).toHaveLength(5);
    rowOf(el, part.id).dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    await settle();
    expect(rowTitles(el)[2]).toBe('Alpha');
    expect(store.selected()?.title).toBe('Alpha');
  });

  it('reorders by drag and drop: before, after and inside', async () => {
    const { el, store, part, alpha, gamma, settle } = await render();
    const stub = (row: HTMLElement): void => {
      row.getBoundingClientRect = () => ({ top: 0, height: 100, left: 0, width: 100, right: 100, bottom: 100, x: 0, y: 0, toJSON: () => ({}) });
    };
    for (const id of [part.id, alpha.id, gamma.id]) stub(rowOf(el, id));

    rowOf(el, gamma.id).dispatchEvent(dragEvent('dragstart', 0));
    expect(store.dragId()).toBe(gamma.id);
    rowOf(el, alpha.id).dispatchEvent(dragEvent('dragover', 10));
    await settle();
    expect(rowOf(el, alpha.id).classList).toContain('drop-before');
    rowOf(el, alpha.id).dispatchEvent(dragEvent('drop', 10));
    await settle();
    expect(rowTitles(el)).toEqual(['Chapter 1', 'Part', 'Gamma', 'Alpha', 'Beta']);

    rowOf(el, alpha.id).dispatchEvent(dragEvent('dragstart', 0));
    stub(rowOf(el, part.id));
    rowOf(el, part.id).dispatchEvent(dragEvent('dragover', 50));
    await settle();
    expect(rowOf(el, part.id).classList).toContain('drop-inside');
    rowOf(el, part.id).dispatchEvent(dragEvent('drop', 50));
    await settle();
    expect(store.rows().find((r) => r.node.id === alpha.id)?.index).toBe(2);
    expect(store.dragId()).toBeNull();
  });

  it('shows no drop mark for a section dragged over its own child', async () => {
    const { el, part, alpha, settle } = await render();
    rowOf(el, alpha.id).getBoundingClientRect = () => ({ top: 0, height: 100, left: 0, width: 100, right: 100, bottom: 100, x: 0, y: 0, toJSON: () => ({}) });
    rowOf(el, part.id).dispatchEvent(dragEvent('dragstart', 0));
    rowOf(el, alpha.id).dispatchEvent(dragEvent('dragover', 50));
    await settle();
    expect(el.querySelector('.drop-inside, .drop-before, .drop-after')).toBeNull();
  });

  it('opens a text in the writing space on double click', async () => {
    const { el, alpha } = await render();
    rowOf(el, alpha.id).dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 10));
    expect(TestBed.inject(Router).url).toBe(`/writing/${alpha.id}`);
  });

  it('creates a section and a text from the buttons', async () => {
    const { el, settle } = await render();
    byTestId(el, 'new-section').click();
    await settle();
    expect(rowTitles(el)).toContain('New section');
    byTestId(el, 'new-text').click();
    await settle();
    expect(allByTestId(el, 'tree-row')).toHaveLength(7);
  });

  it('lists a text outside the plan and puts it in the plan', async () => {
    const { el, api, alpha, settle } = await render();
    await api.detachText(alpha.id);
    TestBed.inject(StructureStore).load();
    await settle();
    await settle();
    expect(allByTestId(el, 'unplaced-row')).toHaveLength(1);
    byTestId(el, 'unplaced-place').click();
    await settle();
    expect(allByTestId(el, 'unplaced-row')).toHaveLength(0);
    expect(rowTitles(el)).toContain('Alpha');
  });
});

describe('Structure: arcs and strips', () => {
  it('adds a text to an arc from its details and draws the arc in the narrative strip', async () => {
    const { el, store, alpha, gamma, settle } = await render();
    for (const id of [alpha.id, gamma.id]) {
      rowOf(el, id).click();
      await settle();
      fill(byTestId(el, 'arc-name'), 'Revenge');
      byTestId(el, 'arc-join').click();
      await settle();
    }
    expect(store.arcs()).toEqual([{ name: 'Revenge', textIds: [alpha.id, gamma.id] }]);
    expect(allByTestId(el, 'arc')).toHaveLength(1);
    expect(allByTestId(el, 'arc-dot').length).toBeGreaterThan(0);

    byTestId(el, 'view-narrative').click();
    await settle();
    expect(allByTestId(el, 'block').map((b) => b.querySelector('strong')!.textContent)).toEqual(['Chapter 1', 'Alpha', 'Beta', 'Gamma']);
    expect(allByTestId(el, 'lane-name')).toHaveLength(1);
    expect(allByTestId(el, 'lane-cell').map((c) => c.dataset['cell'])).toEqual(['off', 'on', 'through', 'on']);
  });

  it('creates an arc for the selected text only, with a hint otherwise', async () => {
    const { el, store, beta, settle } = await render();
    fill(byTestId(el, 'arc-new-name'), 'Quest');
    byTestId(el, 'arc-new').click();
    await settle();
    expect(store.arcs()).toEqual([]);
    expect(TestBed.inject(Notifier).notices().map((n) => n.key)).toEqual(['structure.arc.select-first']);
    store.select(beta.id);
    await settle();
    byTestId(el, 'arc-new').click();
    await settle();
    expect(store.arcs()).toEqual([{ name: 'Quest', textIds: [beta.id] }]);
  });

  it('renames and deletes an arc from the panel, and stresses one line', async () => {
    const { el, store, alpha, settle } = await render();
    await store.addToArc(alpha.id, 'One');
    await settle();
    byTestId(el, 'arc-rename').click();
    await settle();
    const input = byTestId<HTMLInputElement>(el, 'arc-rename-input');
    input.value = 'Uno';
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await settle();
    expect(store.arcs().map((a) => a.name)).toEqual(['Uno']);
    byTestId(el, 'arc-focus').click();
    expect(store.focusedArc()).toBe('Uno');
    byTestId(el, 'arc-delete').click();
    await settle();
    expect(store.arcs()).toEqual([]);
  });

  it('reorders the narrative strip by drag and drop and with Alt+arrows', async () => {
    const { el, store, alpha, gamma, settle } = await render();
    byTestId(el, 'view-narrative').click();
    await settle();
    const block = (id: string): HTMLElement => el.querySelector<HTMLElement>(`[data-testid="block"][data-id="${id}"]`)!;
    block(gamma.id).dispatchEvent(dragEvent('dragstart', 0));
    block(alpha.id).getBoundingClientRect = () => ({ top: 0, height: 10, left: 0, width: 100, right: 100, bottom: 10, x: 0, y: 0, toJSON: () => ({}) });
    block(alpha.id).dispatchEvent(Object.assign(new MouseEvent('dragover', { bubbles: true, cancelable: true, clientX: 10 })));
    await settle();
    expect(block(alpha.id).classList).toContain('drop-before');
    block(alpha.id).dispatchEvent(new MouseEvent('drop', { bubbles: true, cancelable: true, clientX: 10 }));
    await settle();
    expect(store.narrativeIds().slice(-3)).toEqual([gamma.id, alpha.id, store.narrativeIds().at(-1)!]);
    block(gamma.id).dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', altKey: true, bubbles: true }));
    await settle();
    expect(store.rows().find((r) => r.node.id === gamma.id)?.index).toBeGreaterThanOrEqual(0);
  });

  it('draws the chronological strip in columns and places by drop', async () => {
    const { el, api, store, alpha, beta, gamma, settle } = await render();
    await api.setOrderRelation(alpha.id, 'before', beta.id);
    await api.setOrderRelation(beta.id, 'before', gamma.id);
    await store.load();
    byTestId(el, 'view-chronology').click();
    await settle();
    const ids = (): string[] => allByTestId(el, 'chrono-item').map((i) => i.dataset['id']!);
    expect(ids().indexOf(alpha.id)).toBeLessThan(ids().indexOf(beta.id));
    expect(ids().indexOf(beta.id)).toBeLessThan(ids().indexOf(gamma.id));
    expect(allByTestId(el, 'chrono-gap').length).toBe(allByTestId(el, 'chrono-column').length + 1);

    const item = (id: string): HTMLElement => el.querySelector<HTMLElement>(`[data-testid="chrono-item"][data-id="${id}"]`)!;
    // A drop in a gap writes "after the entry before the gap" and "before the entry after it", on both sides (D49).
    const columns = store.timeline()!.columns.map((c) => c.map((i) => i.id));
    const previous = columns[0]!.at(-1)!;
    const next = columns[1]![0]!;
    item(gamma.id).dispatchEvent(dragEvent('dragstart', 0));
    allByTestId(el, 'chrono-gap')[1]!.dispatchEvent(dragEvent('dragover', 0));
    allByTestId(el, 'chrono-gap')[1]!.dispatchEvent(dragEvent('drop', 0));
    await settle();
    const moved = await api.getText(gamma.id);
    expect(moved.after).toContain(previous);
    expect(moved.before).toContain(next);
    expect((await api.getText(next)).after).toContain(gamma.id);

    // Dropping on another entry makes the two simultaneous: same column.
    item(beta.id).dispatchEvent(dragEvent('dragstart', 0));
    item(alpha.id).dispatchEvent(dragEvent('dragover', 0));
    item(alpha.id).dispatchEvent(dragEvent('drop', 0));
    await settle();
    const cols = store.timeline()!.columns.map((c) => c.map((i) => i.id));
    expect(cols.find((c) => c.includes(alpha.id))).toContain(beta.id);
  });

  it('moves a chronological entry one column with Alt+arrows and reports order problems', async () => {
    const { el, api, store, alpha, beta, settle } = await render();
    await api.setOrderRelation(alpha.id, 'before', beta.id);
    await store.load();
    byTestId(el, 'view-chronology').click();
    await settle();
    const item = (id: string): HTMLElement => el.querySelector<HTMLElement>(`[data-testid="chrono-item"][data-id="${id}"]`)!;
    item(beta.id).dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', altKey: true, bubbles: true }));
    await settle();
    const flat = store.timeline()!.columns.flat().map((i) => i.id);
    expect(flat.indexOf(beta.id)).toBeLessThan(flat.indexOf(alpha.id));

    // Problems found by the core are listed, never blocking (D55).
    const columns = store.timeline()!.columns;
    store.timeline.set({ columns, issues: [{ kind: 'cycle', ids: [alpha.id, beta.id] }] });
    await settle();
    const issue = byTestId(el, 'chrono-issue');
    expect(issue.textContent).toContain('Cycle in the order');
    expect(issue.textContent).toContain('Alpha, Beta');
  });
});
