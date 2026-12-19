import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { byTestId, setupHarness } from '../../../testing/harness';
import { ContextMenu } from './context-menu';

@Component({
  imports: [ContextMenu],
  template: `<wyon-context-menu [x]="12" [y]="34" testId="menu" (closed)="count.set(count() + 1)"><button type="button">Cut</button></wyon-context-menu>`,
})
class Host {
  readonly count = signal(0);
}

describe('ContextMenu', () => {
  it('sits at the pointer and closes on any click or Escape', async () => {
    await setupHarness();
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const menu = byTestId(fixture.nativeElement as HTMLElement, 'menu');
    expect(menu.getAttribute('role')).toBe('menu');
    expect([menu.style.left, menu.style.top]).toEqual(['12px', '34px']);
    document.body.click();
    expect(fixture.componentInstance.count()).toBe(1);
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(fixture.componentInstance.count()).toBe(2);
  });
});
