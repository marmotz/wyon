import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { CommandRegistry } from '../core/commands/command-registry';
import { allByTestId, byTestId, fill, setupHarness } from '../../testing/harness';
import { Inbox } from './inbox';
import { InboxStore } from './inbox-store';

const wait = (ms = 25): Promise<void> => new Promise((r) => setTimeout(r, ms));

async function render(extra: string[] = []) {
  const h = await setupHarness({ project: true });
  for (const body of extra) {
    await wait(5); // notes created in the same millisecond have no defined order
    await h.api.captureNote(body);
  }
  const fixture = TestBed.createComponent(Inbox);
  await fixture.whenStable();
  await wait();
  await fixture.whenStable();
  return { ...h, fixture, el: fixture.nativeElement as HTMLElement, store: TestBed.inject(InboxStore) };
}

async function open(fixture: { whenStable(): Promise<unknown> }, el: HTMLElement, index = 0): Promise<void> {
  allByTestId(el, 'note-open')[index]!.click();
  await wait();
  await fixture.whenStable();
}

describe('Inbox', () => {
  it('lists the notes with title and excerpt, newest first', async () => {
    const { el } = await render(['Second note\nwith details']);
    const notes = allByTestId(el, 'note');
    expect(notes).toHaveLength(2);
    expect(notes[0]!.textContent).toContain('Second note');
    expect(notes[0]!.textContent).toContain('with details');
  });

  it('says so when there is nothing to sort', async () => {
    const { api, fixture, el, store } = await render();
    await api.trashNote((await api.listInbox())[0]!.id);
    await store.refresh();
    await fixture.whenStable();
    expect(byTestId(el, 'note-empty').textContent).toContain('No notes waiting');
  });

  it('filters with the search box', async () => {
    const { fixture, el } = await render(['Zebra crossing']);
    fill(byTestId(el, 'inbox-search'), 'zebra');
    await wait();
    await fixture.whenStable();
    expect(allByTestId(el, 'note')).toHaveLength(1);
  });

  it('opens a note in a text area and classifies it as a sheet with the toolbar', async () => {
    const { api, fixture, el } = await render();
    await open(fixture, el);
    expect(byTestId<HTMLTextAreaElement>(el, 'note-body').value).toContain('lighthouse');
    fill(byTestId(el, 'destination'), 'place', 'change');
    fill(byTestId(el, 'classify-title'), 'The lighthouse');
    await fixture.whenStable();
    byTestId(el, 'classify-note').click();
    await wait(40);
    await fixture.whenStable();
    expect((await api.listSheets()).find((s) => s.title === 'The lighthouse')?.type).toBe('place');
    expect(allByTestId(el, 'note')).toHaveLength(0);
    expect(byTestId(el, 'classified').textContent).toContain('new sheet');
  });

  it('classifies as a text in a chosen plan section', async () => {
    const { api, fixture, el } = await render();
    const section = await api.createSection({ title: 'Act I' });
    await TestBed.inject(InboxStore).refresh();
    await fixture.whenStable();
    await open(fixture, el);
    fill(byTestId(el, 'destination'), 'text', 'change');
    await fixture.whenStable();
    fill(byTestId(el, 'classify-section'), section.id, 'change');
    await fixture.whenStable();
    byTestId(el, 'classify-note').click();
    await wait(40);
    const plan = await api.getPlan();
    const act = plan.items.find((i) => i.kind === 'section');
    expect(act && act.kind === 'section' ? act.children.length : 0).toBe(1);
  });

  it('classifies only the selected part of the note (split)', async () => {
    const { api, fixture, el, store } = await render();
    await open(fixture, el);
    const area = byTestId<HTMLTextAreaElement>(el, 'note-body');
    expect((byTestId(el, 'classify-selection') as HTMLButtonElement).disabled).toBe(true);
    area.setSelectionRange(0, 'A lighthouse keeper who never sleeps'.length);
    area.dispatchEvent(new Event('select', { bubbles: true }));
    await fixture.whenStable();
    expect(store.selection()).toEqual({ start: 0, end: 'A lighthouse keeper who never sleeps'.length });
    byTestId(el, 'classify-selection').click();
    await wait(40);
    await fixture.whenStable();
    expect(allByTestId(el, 'note')).toHaveLength(1);
    expect((await api.listSheets()).length).toBe(5);
    expect(byTestId(el, 'classified').textContent).toContain('rest of the note is kept');
  });

  it('classifies by dragging a note onto a destination', async () => {
    const { api, fixture, el } = await render();
    const note = allByTestId(el, 'note')[0]!;
    note.dispatchEvent(new Event('dragstart', { bubbles: true }));
    await open(fixture, el);
    note.dispatchEvent(new Event('dragstart', { bubbles: true }));
    const zone = byTestId(el, 'drop-organization');
    zone.dispatchEvent(new Event('dragover', { bubbles: true, cancelable: true }));
    await fixture.whenStable();
    expect(zone.classList.contains('over')).toBe(true);
    zone.dispatchEvent(new Event('drop', { bubbles: true, cancelable: true }));
    await wait(40);
    expect((await api.listSheets()).some((s) => s.type === 'organization')).toBe(true);
  });

  it('moves to the trash, shows the trash, restores and deletes for good', async () => {
    const { api, fixture, el } = await render();
    await open(fixture, el);
    byTestId(el, 'trash-note').click();
    await wait(30);
    await fixture.whenStable();
    expect(allByTestId(el, 'note')).toHaveLength(0);
    byTestId(el, 'tab-trash').click();
    await wait();
    await fixture.whenStable();
    expect(allByTestId(el, 'note')).toHaveLength(1);
    await open(fixture, el);
    expect(byTestId(el, 'trash-preview').textContent).toContain('lighthouse');
    byTestId(el, 'restore-note').click();
    await wait(30);
    expect(await api.inboxCount()).toBe(1);
    await fixture.whenStable();
    byTestId(el, 'tab-trash').click();
    await wait();
    await fixture.whenStable();
    expect(el.querySelector('[data-testid="note-empty"]')).not.toBeNull();
  });

  it('empties the trash', async () => {
    const { api, fixture, el, store } = await render();
    await api.trashNote((await api.listInbox())[0]!.id);
    await store.refresh();
    await store.setView('trash');
    await fixture.whenStable();
    byTestId(el, 'empty-trash').click();
    await wait(30);
    expect(await api.listTrash()).toEqual([]);
  });

  it('registers palette commands to classify and trash while it is shown', async () => {
    const { api, fixture, el } = await render();
    const registry = TestBed.inject(CommandRegistry);
    expect(registry.get('inbox.classify.character')?.enabled?.()).toBe(false);
    await open(fixture, el);
    expect(registry.get('inbox.classify.character')?.enabled?.()).toBe(true);
    await registry.run('inbox.classify.character');
    await wait(40);
    expect((await api.listSheets()).some((s) => s.type === 'character' && s.title !== 'Alice Martin' && s.title !== 'Robert Machin')).toBe(true);
    fixture.destroy();
    expect(registry.get('inbox.classify.character')).toBeUndefined();
  });
});
