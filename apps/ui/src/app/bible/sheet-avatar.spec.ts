import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ARC_COLORS } from '../structure/arc-colors';
import { byTestId, setupHarness, waitFor } from '../../testing/harness';
import { stubObjectUrls } from '../../testing/object-urls';
import { BibleStore } from './bible-store';
import { SheetAvatar, avatarTextColor, contrastRatio, sheetInitial } from './sheet-avatar';

const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);

async function render(sheet: { id: string; title: string; avatar?: { color: string } | { image: string } }) {
  const h = await setupHarness({ project: true });
  const fixture = TestBed.createComponent(SheetAvatar);
  fixture.componentRef.setInput('sheet', sheet);
  await fixture.whenStable();
  return { ...h, fixture, el: fixture.nativeElement as HTMLElement };
}

describe('SheetAvatar', () => {
  beforeEach(() => stubObjectUrls());
  afterEach(() => vi.restoreAllMocks());

  it('shows the initial on the default accent when the sheet has no avatar', async () => {
    const { el } = await render({ id: 's1', title: 'alice' });
    const initial = byTestId(el, 'avatar-initial');
    expect(initial.textContent!.trim()).toBe('A');
    expect(initial.style.background).toBe('');
    expect(el.querySelector('img')).toBeNull();
  });

  it('shows the initial on the chosen color, with a readable text color', async () => {
    const { el } = await render({ id: 's1', title: 'Bob', avatar: { color: '#2f9e44' } });
    const initial = byTestId(el, 'avatar-initial');
    expect(initial.textContent!.trim()).toBe('B');
    expect(initial.style.background).toBe('rgb(47, 158, 68)');
    expect(initial.style.color).toBe('rgb(17, 17, 17)');
  });

  it('shows the image once it is read, and the initial until then', async () => {
    const { api, fixture, el } = await render({ id: 'x', title: 'Zed' });
    const sheet = await api.createSheet({ type: 'character', title: 'Zed' });
    await api.setSheetAvatar(sheet.id, { image: png });
    fixture.componentRef.setInput('sheet', { id: sheet.id, title: 'Zed', avatar: { image: `avatars/${sheet.id}.png` } });
    await fixture.whenStable();
    expect(el.querySelector('[data-testid="avatar-initial"]')).not.toBeNull();
    await waitFor(() => TestBed.inject(BibleStore).avatarUrls()[sheet.id] !== undefined);
    await fixture.whenStable();
    expect(byTestId<HTMLImageElement>(el, 'avatar-image').getAttribute('src')).toMatch(/^blob:/);
    expect(el.querySelector('[data-testid="avatar-initial"]')).toBeNull();
  });

  it('computes the initial and picks a text color readable on every palette color', () => {
    expect(sheetInitial('  émile')).toBe('É');
    expect(sheetInitial('   ')).toBe('?');
    for (const color of ARC_COLORS) {
      expect(contrastRatio(color, avatarTextColor(color))).toBeGreaterThanOrEqual(4.3);
    }
  });
});
