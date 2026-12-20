import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { CommandRegistry } from '../../core/commands/command-registry';
import { allByTestId, byTestId, fill, setupHarness } from '../../../testing/harness';
import { fold } from '../../shared/ui/match-segments';
import { CommandPalette } from './command-palette';
import { PaletteService, providePaletteSource } from './palette.service';

async function render() {
  await setupHarness({ project: true });
  const registry = TestBed.inject(CommandRegistry);
  registry.init();
  const fixture = TestBed.createComponent(CommandPalette);
  const palette = TestBed.inject(PaletteService);
  return { fixture, palette, registry, el: fixture.nativeElement as HTMLElement };
}

describe('CommandPalette', () => {
  it('is closed until opened', async () => {
    const { fixture, el } = await render();
    await fixture.whenStable();
    expect(el.querySelector('[data-testid="palette-input"]')).toBeNull();
  });

  it('lists the available commands with their shortcuts when opened', async () => {
    const { fixture, palette, el } = await render();
    palette.open();
    await fixture.whenStable();
    const rows = allByTestId(el, 'palette-row').map((r) => r.textContent ?? '');
    expect(rows.some((r) => r.includes('Bible') && r.includes('Alt+4'))).toBe(true);
    expect(rows.some((r) => r.includes('Quick note') && r.includes('Alt+N'))).toBe(true);
  });

  it('filters by typed letters, ignoring case and accents', async () => {
    const { fixture, palette, el } = await render();
    palette.open();
    await fixture.whenStable();
    fill(byTestId(el, 'palette-input'), 'BIBLE');
    await fixture.whenStable();
    const rows = allByTestId(el, 'palette-row');
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => /bible/i.test(r.textContent ?? ''))).toBe(true);
    fill(byTestId(el, 'palette-input'), 'zzzzzz');
    await fixture.whenStable();
    expect(byTestId(el, 'palette-empty')).toBeTruthy();
    expect(fold('Événement')).toBe('evenement');
  });

  it('runs the highlighted command with Enter and closes', async () => {
    const { fixture, palette, registry, el } = await render();
    const run = vi.fn();
    registry.register({ id: 'test.cmd', labelKey: 'cmd.theme.toggle', keywords: ['unique-keyword'], run });
    palette.open();
    await fixture.whenStable();
    const input = byTestId<HTMLInputElement>(el, 'palette-input');
    fill(input, 'unique-keyword');
    await fixture.whenStable();
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await fixture.whenStable();
    expect(run).toHaveBeenCalledOnce();
    expect(palette.isOpen()).toBe(false);
  });

  it('moves with the arrow keys, wraps around, and closes with Escape', async () => {
    const { fixture, palette, el } = await render();
    palette.open();
    await fixture.whenStable();
    const input = byTestId<HTMLInputElement>(el, 'palette-input');
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    await fixture.whenStable();
    const rows = allByTestId(el, 'palette-row');
    expect(rows.at(-1)?.classList.contains('active')).toBe(true);
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await fixture.whenStable();
    expect(palette.isOpen()).toBe(false);
  });

  it('hides commands that are not enabled (no project open)', async () => {
    await setupHarness();
    TestBed.inject(CommandRegistry).init();
    const fixture = TestBed.createComponent(CommandPalette);
    TestBed.inject(PaletteService).open();
    await fixture.whenStable();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).not.toContain('Quick note');
    expect(text).toContain('Open a project');
  });

  it('shows entries of palette sources once something is typed', async () => {
    const run = vi.fn();
    await setupHarness({
      project: true,
      providers: [providePaletteSource(() => ({ id: 'demo', search: (q) => [{ id: `x:${q}`, label: `Found ${q}`, hint: 'demo', run }] }))],
    });
    TestBed.inject(CommandRegistry).init();
    const fixture = TestBed.createComponent(CommandPalette);
    const el = fixture.nativeElement as HTMLElement;
    TestBed.inject(PaletteService).open();
    await fixture.whenStable();
    expect(el.textContent).not.toContain('Found');
    fill(byTestId(el, 'palette-input'), 'abc');
    await fixture.whenStable();
    const row = allByTestId(el, 'palette-row').find((r) => (r.textContent ?? '').includes('Found abc'));
    expect(row).toBeTruthy();
    row!.click();
    expect(run).toHaveBeenCalledOnce();
  });
});
