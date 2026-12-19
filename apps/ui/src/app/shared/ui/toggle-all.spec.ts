import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { byTestId, setupHarness } from '../../../testing/harness';
import { ToggleAll } from './toggle-all';

@Component({
  imports: [ToggleAll],
  template: `<wyon-toggle-all [expanded]="open()" testId="all" (toggled)="open.set(!open())" />`,
})
class Host {
  readonly open = signal(true);
}

describe('ToggleAll', () => {
  it('offers to collapse while something is open, then to expand', async () => {
    await setupHarness();
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const button = byTestId(el, 'all');
    expect(button.textContent).toContain('Collapse all');
    button.click();
    await fixture.whenStable();
    expect(button.textContent).toContain('Expand all');
    expect(byTestId.bind(null, el, 'icon-expand-all')).not.toThrow();
  });
});
