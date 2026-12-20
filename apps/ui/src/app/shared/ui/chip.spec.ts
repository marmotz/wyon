import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { Chip } from './chip';

@Component({
  imports: [Chip],
  template: `
    <div (click)="bubbled.set(true)">
      <span wyon-chip id="plain">Plain</span>
      <span wyon-chip tone="danger" hash id="danger">Missing</span>
      <span wyon-chip removable removeLabel="Remove" removeTestId="rm" id="link" (removed)="count.set(count() + 1)">Name</span>
      <span wyon-chip tone="accent" removable removeTestId="rm-accent" id="accent">hero</span>
      <li wyon-chip removable removeLook="ghost" glyph="x" removeTestId="rm-ghost">Town</li>
    </div>
    <button type="button" wyon-chip kind="tag" removable id="filter">#hero</button>
  `,
})
class Host {
  readonly count = signal(0);
  readonly bubbled = signal(false);
}

describe('Chip', () => {
  const render = async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    return { fixture, host: fixture.componentInstance, q: (s: string) => el.querySelector<HTMLElement>(s)! };
  };

  it('draws a label with its tone and hash', async () => {
    const { q } = await render();
    expect(q('#plain').className).toBe('chip');
    expect(q('#plain').querySelector('button')).toBeNull();
    expect([...q('#danger').classList].sort()).toEqual(['chip', 'danger', 'tag']);
  });

  it('removes through its own button without bubbling', async () => {
    const { host, q } = await render();
    const button = q('[data-testid="rm"]');
    expect(button.getAttribute('aria-label')).toBe('Remove');
    expect(button.getAttribute('data-variant')).toBe('link');
    expect(q('#link').textContent!.replace(/\s+/g, ' ').trim()).toBe('Name ×');
    button.click();
    expect(host.count()).toBe(1);
    expect(host.bubbled()).toBe(false);
  });

  it('keeps the remove button beside a long label', async () => {
    const { q } = await render();
    const style = getComputedStyle(q('#link'));
    expect([style.display, style.alignItems]).toEqual(['inline-flex', 'center']);
    expect(getComputedStyle(q('#link button')).flexShrink).toBe('0');
    expect(q('#plain').classList.contains('removable')).toBe(false);
  });

  it('adapts the remove button to the look', async () => {
    const { q } = await render();
    expect(q('#accent').classList.contains('chip')).toBe(false);
    expect(q('[data-testid="rm-accent"]').classList.contains('round')).toBe(true);
    expect(q('[data-testid="rm-ghost"]').getAttribute('data-variant')).toBe('ghost');
    expect(q('[data-testid="rm-ghost"]').textContent).toBe('x');
  });

  it('is itself the remove control when it is a button', async () => {
    const { q } = await render();
    const filter = q('#filter');
    expect(filter.getAttribute('data-kind')).toBe('tag');
    expect(filter.classList.contains('chip')).toBe(false);
    expect(filter.querySelector('button')).toBeNull();
    expect(filter.querySelector('[aria-hidden="true"]')!.textContent).toBe('×');
  });
});
