import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { byTestId, setupHarness } from '../../../testing/harness';
import { Dialog } from './dialog';

@Component({
  imports: [Dialog],
  template: `
    <button type="button" data-testid="opener">Open</button>
    @if (open()) {
      <wyon-dialog label="Link" testId="back" (closed)="open.set(false)">
        <input data-testid="first" />
        <input data-testid="marked" data-autofocus />
      </wyon-dialog>
    }
  `,
})
class Host {
  readonly open = signal(false);
}

async function render() {
  await setupHarness();
  const fixture = TestBed.createComponent(Host);
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  const open = async () => {
    byTestId(el, 'opener').focus();
    fixture.componentInstance.open.set(true);
    await fixture.whenStable();
  };
  await open();
  return { fixture, el, host: fixture.componentInstance, open };
}

describe('Dialog', () => {
  it('is a labelled modal window that focuses the marked field', async () => {
    const { el } = await render();
    const box = el.querySelector('[role="dialog"]')!;
    expect(box.getAttribute('aria-modal')).toBe('true');
    expect(box.getAttribute('aria-label')).toBe('Link');
    expect(document.activeElement).toBe(byTestId(el, 'marked'));
  });

  it('closes on Escape, wherever the focus is, and gives the focus back', async () => {
    const { fixture, el, host } = await render();
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await fixture.whenStable();
    expect(host.open()).toBe(false);
    expect(document.activeElement).toBe(byTestId(el, 'opener'));
  });

  it('closes on a backdrop click, not on a click inside the window', async () => {
    const { fixture, el, host } = await render();
    byTestId(el, 'first').click();
    expect(host.open()).toBe(true);
    byTestId(el, 'back').click();
    await fixture.whenStable();
    expect(host.open()).toBe(false);
  });
});
