import { TestBed } from '@angular/core/testing';
import type { ContextMenuRequest, WyonApi } from '@wyon/core';
import { describe, expect, it, vi } from 'vitest';
import { allByTestId, byTestId, setupHarness } from '../../../testing/harness';
import { Notifier } from '../../core/util/notifier';
import { CorrectionMenu } from './correction-menu';

async function render(project = true) {
  let send: (request: ContextMenuRequest) => void = () => undefined;
  const stop = vi.fn();
  const { api } = await setupHarness({ project });
  vi.spyOn(api as WyonApi, 'onContextMenu').mockImplementation((listener) => ((send = listener), stop));
  const replace = vi.spyOn(api, 'replaceMisspelling');
  const add = vi.spyOn(api, 'addWord');
  const fixture = TestBed.createComponent(CorrectionMenu);
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  const rightClick = async (word: string, suggestions: string[] = []) => {
    send({ x: 12, y: 34, word, suggestions });
    await fixture.whenStable();
  };
  const menu = () => el.querySelector<HTMLElement>('[data-testid="correction-menu"]');
  return { api, fixture, el, rightClick, menu, replace, add, stop };
}

describe('CorrectionMenu', () => {
  it('shows nothing until a misspelled word is right clicked', async () => {
    const { rightClick, menu } = await render();
    await rightClick('');
    expect(menu()).toBeNull();
    await rightClick('helo', ['hello']);
    expect([menu()!.style.left, menu()!.style.top]).toEqual(['12px', '34px']);
    await rightClick('');
    expect(menu()).toBeNull();
  });

  it('replaces the word with the chosen suggestion, the field keeping its selection', async () => {
    const { fixture, el, rightClick, menu, replace } = await render();
    await rightClick('helo', ['hello', 'halo']);
    const suggestions = allByTestId(el, 'correction-suggestion');
    expect(suggestions.map((s) => s.textContent!.trim())).toEqual(['hello', 'halo']);
    const press = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
    suggestions[1]!.dispatchEvent(press);
    expect(press.defaultPrevented).toBe(true);
    suggestions[1]!.click();
    await fixture.whenStable();
    expect(replace).toHaveBeenCalledWith('halo');
    expect(menu()).toBeNull();
  });

  it('adds the word to the project or the global dictionary', async () => {
    const { api, fixture, el, rightClick, add } = await render();
    await rightClick('Brindemer');
    byTestId(el, 'correction-add-project').click();
    await rightClick('Wyon');
    byTestId(el, 'correction-add-global').click();
    await fixture.whenStable();
    expect(add.mock.calls).toEqual([['Brindemer', 'project'], ['Wyon', 'global']]);
    await api.closeProject();
  });

  it('offers only the global dictionary when no project is open', async () => {
    const { el, rightClick } = await render(false);
    await rightClick('helo');
    expect(el.querySelector('[data-testid="correction-add-project"]')).toBeNull();
    expect(byTestId(el, 'correction-add-global').textContent).toContain('global dictionary');
  });

  it('tells the author when the word cannot be added', async () => {
    const { fixture, el, rightClick, add } = await render();
    add.mockRejectedValueOnce(new Error('disk full'));
    await rightClick('helo');
    byTestId(el, 'correction-add-global').click();
    await fixture.whenStable();
    expect(TestBed.inject(Notifier).notices()).toHaveLength(1);
  });

  it('closes on Escape without letting the window around the field see the key', async () => {
    const { fixture, rightClick, menu } = await render();
    const outside = vi.fn();
    document.addEventListener('keydown', outside);
    const escape = () => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    await rightClick('helo');
    escape();
    await fixture.whenStable();
    expect(menu()).toBeNull();
    expect(outside).not.toHaveBeenCalled();
    escape();
    expect(outside).toHaveBeenCalledTimes(1);
    document.removeEventListener('keydown', outside);
  });

  it('stops listening when destroyed', async () => {
    const { fixture, stop } = await render();
    fixture.destroy();
    expect(stop).toHaveBeenCalled();
  });
});
