import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SheetSummary } from '@wyon/core';
import { allByTestId, byTestId, setupHarness, waitFor } from '../../testing/harness';
import { stubObjectUrls } from '../../testing/object-urls';
import { StatusStore } from '../core/project/status-store';
import { BibleStore } from './bible-store';
import { SheetIdentity } from './sheet-identity';

const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);

const summary = (over: Partial<SheetSummary> = {}): SheetSummary => ({ id: 's1', type: 'character', title: 'Alice', tags: [], ...over }) as SheetSummary;

async function render(sheet: SheetSummary) {
  const h = await setupHarness({ project: true });
  const fixture = TestBed.createComponent(SheetIdentity);
  fixture.componentRef.setInput('sheet', sheet);
  await fixture.whenStable();
  return { ...h, fixture, el: fixture.nativeElement as HTMLElement };
}

describe('SheetIdentity', () => {
  beforeEach(() => stubObjectUrls());
  afterEach(() => vi.restoreAllMocks());

  it('shows the name and the initial on the default accent', async () => {
    const { el } = await render(summary());
    expect(byTestId(el, 'identity-name').textContent!.trim()).toBe('Alice');
    const initial = byTestId(el, 'avatar-initial');
    expect(initial.textContent!.trim()).toBe('A');
    expect(initial.style.background).toBe('');
  });

  it('shows the initial on the sheet color', async () => {
    const { el } = await render(summary({ avatar: { color: '#2f9e44' } }));
    expect(byTestId(el, 'avatar-initial').style.background).toBe('rgb(47, 158, 68)');
  });

  it('shows the avatar image once it is read', async () => {
    const { api, fixture, el } = await render(summary());
    const sheet = await api.createSheet({ type: 'character', title: 'Zed' });
    await api.setSheetAvatar(sheet.id, { image: png });
    fixture.componentRef.setInput('sheet', summary({ id: sheet.id, title: 'Zed', avatar: { image: `avatars/${sheet.id}.png` } }));
    await fixture.whenStable();
    await waitFor(() => TestBed.inject(BibleStore).avatarUrls()[sheet.id] !== undefined);
    await fixture.whenStable();
    expect(byTestId<HTMLImageElement>(el, 'avatar-image').getAttribute('src')).toMatch(/^blob:/);
  });

  it('shows the status as a coloured chip', async () => {
    const { api, fixture, el } = await render(summary({ status: 'done' }));
    await api.updateProjectSettings({ statuses: [{ id: 'done', name: 'Finished', color: 'blue' }] });
    await TestBed.inject(StatusStore).refresh();
    await fixture.whenStable();
    const chip = byTestId(el, 'row-status');
    expect(chip.dataset['color']).toBe('blue');
    expect(chip.textContent).toContain('Finished');
    expect(getComputedStyle(chip).alignSelf).toBe('flex-start');
  });

  it('falls back to the tags, then to the type', async () => {
    const { fixture, el } = await render(summary({ tags: ['a', 'b'] }));
    expect(byTestId(el, 'identity-subtitle').textContent!.trim()).toBe('#a #b');
    expect(allByTestId(el, 'row-status')).toHaveLength(0);
    fixture.componentRef.setInput('sheet', summary({ tags: [] }));
    await fixture.whenStable();
    expect(byTestId(el, 'identity-subtitle').textContent!.trim().length).toBeGreaterThan(0);
    expect(byTestId(el, 'identity-subtitle').textContent).not.toContain('#');
  });

  it('renders no link and no button', async () => {
    const { el } = await render(summary());
    expect(el.querySelector('a, button')).toBeNull();
  });
});
