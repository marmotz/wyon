import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { BibleStore } from '../../bible/bible-store';
import { setupHarness } from '../../../testing/harness';
import { SheetPanelService } from './sheet-panel.service';

const ids = (panel: SheetPanelService): string[] => panel.entries().map((e) => e.id);

describe('SheetPanelService', () => {
  beforeEach(() => localStorage.clear());

  it('opens a sheet by hand once, and shows the panel', async () => {
    await setupHarness({ project: true });
    const panel = TestBed.inject(SheetPanelService);
    expect(panel.visible()).toBe(false);
    panel.open('a');
    expect(panel.entries()[0]).toMatchObject({ origin: 'manual', pinned: false, collapsed: true });
    panel.open('a');
    expect(ids(panel)).toEqual(['a']);
    expect(panel.entries()[0]?.collapsed).toBe(false);
    expect(panel.visible()).toBe(true);
  });

  it('closes, pins, collapses and reorders (D54)', async () => {
    await setupHarness({ project: true });
    const panel = TestBed.inject(SheetPanelService);
    ['a', 'b', 'c'].forEach((id) => panel.open(id));
    panel.moveTo('c', 'a', 'before');
    expect(ids(panel)).toEqual(['c', 'a', 'b']);
    panel.togglePin('a');
    panel.toggleCollapse('b');
    expect(panel.entries().find((e) => e.id === 'a')?.pinned).toBe(true);
    expect(panel.entries().find((e) => e.id === 'b')?.collapsed).toBe(false);
    panel.close('c');
    expect(ids(panel)).toEqual(['a', 'b']);
  });

  it('toggleAll folds every card when one is open, then unfolds them all', async () => {
    await setupHarness({ project: true });
    const panel = TestBed.inject(SheetPanelService);
    panel.setAutomatic(['a', 'b', 'c'], 't1');
    panel.toggleCollapse('a');
    expect(panel.anyExpanded()).toBe(true);
    panel.toggleAll();
    expect(panel.entries().every((e) => e.collapsed)).toBe(true);
    expect(panel.anyExpanded()).toBe(false);
    panel.toggleAll();
    expect(panel.entries().every((e) => !e.collapsed)).toBe(true);
  });

  it('setAutomatic keeps the collapsed state of an automatic entry that is still wanted', async () => {
    await setupHarness({ project: true });
    const panel = TestBed.inject(SheetPanelService);
    panel.setAutomatic(['a', 'b'], 't1');
    panel.toggleCollapse('a');
    panel.setAutomatic(['a', 'b'], 't1');
    expect(panel.entries().find((e) => e.id === 'a')?.collapsed).toBe(false);
    expect(panel.entries().find((e) => e.id === 'b')?.collapsed).toBe(true);
  });

  it('remembers per project which cards were unfolded, however they come back', async () => {
    await setupHarness({ project: true });
    const panel = TestBed.inject(SheetPanelService);
    const collapsed = (id: string): boolean | undefined => panel.entries().find((e) => e.id === id)?.collapsed;
    panel.open('a');
    panel.open('b');
    panel.toggleCollapse('a');
    panel.close('a');
    panel.close('b');
    panel.setAutomatic(['a', 'b'], 't1');
    expect(collapsed('a')).toBe(false);
    expect(collapsed('b')).toBe(true);
    panel.toggleCollapse('a');
    panel.clearAutomatic();
    panel.open('a');
    expect(collapsed('a')).toBe(true);
    panel.open('a');
    expect(collapsed('a')).toBe(false);
    expect(Object.entries(localStorage).find(([k]) => k.startsWith('wyon.expanded-cards:'))?.[1]).toBe('["a"]');
  });

  it('setAutomatic keeps the order the author gave to automatic entries', async () => {
    await setupHarness({ project: true });
    const panel = TestBed.inject(SheetPanelService);
    panel.setAutomatic(['a', 'b', 'c'], 't1');
    panel.moveTo('c', 'a', 'before');
    panel.setAutomatic(['a', 'b', 'c', 'd'], 't1');
    expect(ids(panel)).toEqual(['c', 'a', 'b', 'd']);
    panel.setAutomatic(['a', 'c'], 't1');
    expect(ids(panel)).toEqual(['c', 'a']);
  });

  it('moveTo places an entry before or after a target, and ignores same or unknown targets', async () => {
    await setupHarness({ project: true });
    const panel = TestBed.inject(SheetPanelService);
    ['a', 'b', 'c'].forEach((id) => panel.open(id));
    panel.moveTo('a', 'c', 'after');
    expect(ids(panel)).toEqual(['b', 'c', 'a']);
    panel.moveTo('a', 'b', 'before');
    expect(ids(panel)).toEqual(['a', 'b', 'c']);
    panel.moveTo('b', 'b', 'after');
    panel.moveTo('b', 'zzz', 'before');
    panel.moveTo('zzz', 'a', 'before');
    expect(ids(panel)).toEqual(['a', 'b', 'c']);
  });

  it('automatic entries are replaced by the next context, manual and pinned ones stay', async () => {
    await setupHarness({ project: true });
    const panel = TestBed.inject(SheetPanelService);
    panel.open('manual');
    panel.setAutomatic(['x', 'y'], 'text-1');
    expect(ids(panel)).toEqual(['manual', 'x', 'y']);
    panel.togglePin('y');
    panel.setAutomatic(['z'], 'text-2');
    expect(ids(panel)).toEqual(['manual', 'y', 'z']);
    panel.clearAutomatic();
    expect(ids(panel)).toEqual(['manual', 'y']);
  });

  it('a closed automatic sheet stays closed for the same context, and comes back with a new one', async () => {
    await setupHarness({ project: true });
    const panel = TestBed.inject(SheetPanelService);
    panel.setAutomatic(['x', 'y'], 'text-1');
    panel.close('x');
    panel.setAutomatic(['x', 'y'], 'text-1');
    expect(ids(panel)).toEqual(['y']);
    panel.setAutomatic(['x', 'y'], 'text-2');
    expect(ids(panel)).toEqual(['y', 'x']);
  });

  it('opening an automatic sheet by hand makes it manual', async () => {
    await setupHarness({ project: true });
    const panel = TestBed.inject(SheetPanelService);
    panel.setAutomatic(['x'], 't');
    panel.open('x');
    panel.setAutomatic([], 'u');
    expect(ids(panel)).toEqual(['x']);
  });

  it('shows the sheets linked to a sheet, both directions, without forcing the panel open', async () => {
    const { api } = await setupHarness({ project: true });
    const sheets = await api.listSheets();
    const alice = sheets.find((s) => s.title === 'Alice Martin')!;
    const bob = sheets.find((s) => s.title === 'Robert Machin')!;
    const panel = TestBed.inject(SheetPanelService);
    const linkedToAlice = await panel.showForSheet(alice.id);
    expect(linkedToAlice).toContain(bob.id);
    expect(ids(panel)).toEqual(linkedToAlice.slice());
    expect(panel.visible()).toBe(false);
    // Incoming links count too: Bob is linked with Alice from either side.
    expect(await panel.showForSheet(bob.id)).toContain(alice.id);
  });

  it('shows what is linked to a text: place, characters and appearances, planned ones included (D53)', async () => {
    const { api } = await setupHarness({ project: true });
    const sheets = await api.listSheets();
    const alice = sheets.find((s) => s.title === 'Alice Martin')!;
    const bob = sheets.find((s) => s.title === 'Robert Machin')!;
    const town = sheets.find((s) => s.title === 'Brindemer')!;
    const idea = sheets.find((s) => s.type === 'idea')!;
    const text = await api.createText({ title: 'Scene' });
    await api.updateText(text.id, { location: town.id, characters: [alice.id] });
    await api.updateSheet(bob.id, { appearances: [{ text: text.id, planned: true }] });
    const panel = TestBed.inject(SheetPanelService);
    const shown = await panel.showForText(text.id);
    expect(new Set(shown)).toEqual(new Set([town.id, alice.id, bob.id]));
    expect(shown).not.toContain(idea.id);
    expect(panel.entries().every((e) => e.origin === 'auto')).toBe(true);
    expect(panel.visible()).toBe(true);
    expect(TestBed.inject(BibleStore).loaded()).toBe(true);
  });

  it('shows nothing for a text that does not exist', async () => {
    await setupHarness({ project: true });
    const panel = TestBed.inject(SheetPanelService);
    expect(await panel.showForText('missing')).toEqual([]);
    expect(panel.entries()).toEqual([]);
  });
});
