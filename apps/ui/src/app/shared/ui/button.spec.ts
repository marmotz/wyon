import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { byTestId, setupHarness } from '../../../testing/harness';
import { Button, type ButtonSize, type ButtonVariant } from './button';

@Component({
  imports: [Button],
  template: `
    <button wyon-button type="button" data-testid="plain" (click)="count = count + 1">Go</button>
    <button wyon-button type="button" data-testid="bound" [variant]="variant()" [size]="size()" [disabled]="disabled()" (click)="count = count + 1">Go</button>
    <button wyon-button icon left block type="button" data-testid="flags" aria-label="Pin"><svg viewBox="0 0 24 24"></svg></button>
    <a wyon-button variant="link" data-testid="anchor" href="#x">Link</a>
  `,
})
class Host {
  count = 0;
  readonly variant = signal<ButtonVariant>('primary');
  readonly size = signal<ButtonSize>('sm');
  readonly disabled = signal(false);
}

async function render() {
  await setupHarness();
  const fixture = TestBed.createComponent(Host);
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  return { fixture, host: fixture.componentInstance, get: (id: string) => byTestId(el, id) };
}

const DATA = ['data-variant', 'data-size', 'data-icon', 'data-left', 'data-block'];

describe('Button', () => {
  it('keeps the same font weight when selected, so that the buttons do not move', async () => {
    const { get } = await render();
    const button = get('plain');
    const before = getComputedStyle(button).fontWeight;
    for (const state of ['aria-pressed', 'aria-selected']) {
      button.setAttribute(state, 'true');
      expect(getComputedStyle(button).fontWeight).toBe(before);
      button.removeAttribute(state);
    }
  });

  it('renders a default medium button on the native element, with its content and events', async () => {
    const { host, get } = await render();
    const button = get('plain');
    expect(button.tagName).toBe('BUTTON');
    expect(button.textContent).toBe('Go');
    expect(DATA.filter((name) => button.hasAttribute(name))).toEqual([]);
    button.click();
    expect(host.count).toBe(1);
  });

  it('reflects variant and size changes, and stays natively disabled', async () => {
    const { fixture, host, get } = await render();
    const button = get('bound') as HTMLButtonElement;
    expect(button.getAttribute('data-variant')).toBe('primary');
    expect(button.getAttribute('data-size')).toBe('sm');
    host.variant.set('ghost-danger');
    host.size.set('md');
    host.disabled.set(true);
    await fixture.whenStable();
    expect(button.getAttribute('data-variant')).toBe('ghost-danger');
    expect(button.hasAttribute('data-size')).toBe(false);
    button.click();
    expect(host.count).toBe(0);
  });

  it('supports the icon, left and block flags and anchors', async () => {
    const { get } = await render();
    for (const name of ['data-icon', 'data-left', 'data-block']) expect(get('flags').hasAttribute(name)).toBe(true);
    expect(get('flags').querySelector('svg')).not.toBeNull();
    expect(get('anchor').tagName).toBe('A');
    expect(get('anchor').getAttribute('data-variant')).toBe('link');
  });
});
