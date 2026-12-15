import '../../testing/dom-polyfills';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { FRENCH_PROFILE } from '../../testing/profiles';
import { setupHarness } from '../../testing/harness';
import { ProjectState } from '../core/project/project-state';
import { Notifier } from '../core/util/notifier';
import { SheetPanelService } from '../shell/panel/sheet-panel.service';
import { WritingService } from './writing.service';

async function scene() {
  const h = await setupHarness({ project: true });
  const part = await h.api.createSection({ title: 'Part' });
  const a = await h.api.createText({ title: 'A', parentId: part.id });
  const b = await h.api.createText({ title: 'B', parentId: part.id });
  const c = await h.api.createText({ title: 'C' });
  const service = TestBed.inject(WritingService);
  return { ...h, service, part, a, b, c };
}

describe('WritingService: tabs (D69)', () => {
  it('opens a text in a tab with its title, once, and makes it current', async () => {
    const { service, a } = await scene();
    expect(await service.open(a.id)).toBe(true);
    expect(await service.open(a.id)).toBe(true);
    expect(service.tabs()).toEqual([{ id: a.id, title: 'A' }]);
    expect(service.activeId()).toBe(a.id);
    expect(service.activeTab()?.title).toBe('A');
    expect(await service.open('nope')).toBe(false);
    expect(service.tabs()).toHaveLength(1);
  });

  it('closes a tab: the one on the left becomes current, then none', async () => {
    const { service, a, b, c } = await scene();
    for (const t of [a, b, c]) await service.open(t.id);
    service.close(b.id);
    expect(service.activeId()).toBe(c.id);
    service.close(c.id);
    expect(service.activeId()).toBe(a.id);
    service.close(a.id);
    expect(service.activeId()).toBeNull();
    expect(service.tabs()).toEqual([]);
    service.close('unknown');
  });

  it('cycles through the tabs and wraps around, renames a tab', async () => {
    const { service, a, b, c } = await scene();
    service.cycle(1);
    for (const t of [a, b, c]) await service.open(t.id);
    service.cycle(1);
    expect(service.activeId()).toBe(a.id);
    service.cycle(-1);
    expect(service.activeId()).toBe(c.id);
    service.activate(b.id);
    expect(service.activeId()).toBe(b.id);
    service.activate('unknown');
    expect(service.activeId()).toBe(b.id);
    service.rename(b.id, 'Beta');
    expect(service.tabs().find((t) => t.id === b.id)?.title).toBe('Beta');
  });

  it('creates a new text in the same section, right after the current one, and opens it', async () => {
    const { service, api, a, b } = await scene();
    await service.open(a.id);
    const id = await service.newText();
    expect(id).not.toBeNull();
    expect(service.activeId()).toBe(id);
    const plan = await api.getPlan();
    const section = plan.items.find((n) => n.kind === 'section')!;
    expect(section.kind === 'section' && section.children.map((n) => n.id)).toEqual([a.id, id, b.id]);
  });

  it('creates the new text at the end of the plan when none is open', async () => {
    const { service, api } = await scene();
    const id = await service.newText();
    const plan = await api.getPlan();
    expect(plan.items.at(-1)?.id).toBe(id);
  });

  it('forgets the open texts when the project changes', async () => {
    const { service, a } = await scene();
    await service.open(a.id);
    await TestBed.inject(ProjectState).close();
    await new Promise((r) => setTimeout(r, 0));
    TestBed.tick();
    expect(service.tabs()).toEqual([]);
    expect(service.activeId()).toBeNull();
  });

  it('is ready only with an editor on screen and a current text', async () => {
    const { service, a } = await scene();
    expect(service.ready()).toBe(false);
    await service.open(a.id);
    expect(service.ready()).toBe(false);
    service.controller.set({} as never);
    expect(service.ready()).toBe(true);
  });
});

describe('WritingService: saving and versions', () => {
  it('saves a body, shows the state, and records a version when the author leaves (D72)', async () => {
    const { service, api, a } = await scene();
    expect(await service.save(a.id, 'Premier jet.\n')).toBe(true);
    expect(service.saveState()).toBe('saved');
    expect((await api.getText(a.id)).body).toBe('Premier jet.\n');
    await service.leave(a.id);
    expect(await api.listTextVersions(a.id)).toHaveLength(1);
    await service.save(a.id, 'Second jet.\n');
    await service.leave(a.id);
    expect(await api.listTextVersions(a.id)).toHaveLength(2);
  });

  it('reports a failed save and keeps going', async () => {
    const { service } = await scene();
    expect(await service.save('unknown', 'x')).toBe(false);
    expect(service.saveState()).toBe('error');
    expect(TestBed.inject(Notifier).notices()).toHaveLength(1);
  });
});

describe('WritingService: sheet panel context (D53)', () => {
  it('opens the sheets linked to the text and those its prose links to', async () => {
    const { service, api, a } = await scene();
    const sheets = await api.listSheets();
    const alice = sheets.find((s) => s.title === 'Alice Martin')!;
    const town = sheets.find((s) => s.title === 'Brindemer')!;
    await api.updateText(a.id, { characters: [alice.id] });
    await service.showContext(a.id, [town.id, 'unknown-sheet']);
    const panel = TestBed.inject(SheetPanelService);
    expect(panel.entries().map((e) => e.id).sort()).toEqual([alice.id, town.id].sort());
    expect(panel.context()).toBe(a.id);
    expect(panel.visible()).toBe(true);
  });
});

describe('WritingService: reapply the typography profile (T14)', () => {
  it('converts the saved text, records a version first and asks the page to reload', async () => {
    const { service, api, a } = await scene();
    await api.setProjectProfile(FRENCH_PROFILE);
    await service.save(a.id, 'Il dit "Viens"...\n');
    await service.open(a.id);
    const hooks = { flush: vi.fn(async () => undefined), reload: vi.fn(async () => undefined) };
    service.hooks = hooks;
    await service.reapplyProfile();
    expect(hooks.flush).toHaveBeenCalled();
    expect(hooks.reload).toHaveBeenCalled();
    expect((await api.getText(a.id)).body).toContain('«');
    expect(await api.listTextVersions(a.id)).toHaveLength(1);
    expect(TestBed.inject(Notifier).notices().map((n) => n.key)).toEqual(['writing.profile.applied']);
  });

  it('says so when the text already follows the profile', async () => {
    const { service, api, a } = await scene();
    await api.setProjectProfile(FRENCH_PROFILE);
    await service.save(a.id, 'Rien à changer.\n');
    await service.open(a.id);
    await service.reapplyProfile();
    expect(TestBed.inject(Notifier).notices().map((n) => n.key)).toEqual(['writing.profile.unchanged']);
  });

  it('does nothing without a current text', async () => {
    const { service } = await scene();
    await service.reapplyProfile();
    expect(TestBed.inject(Notifier).notices()).toEqual([]);
  });
});
