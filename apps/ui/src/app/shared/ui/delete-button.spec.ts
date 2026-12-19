import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { byTestId, setupHarness } from '../../../testing/harness';
import { DeleteButton } from './delete-button';

@Component({
  imports: [DeleteButton],
  template: `<wyon-delete-button label="Remove it" testId="rm" (pressed)="count = count + 1" />`,
})
class Host {
  count = 0;
}

describe('DeleteButton', () => {
  it('is an icon-only button named by its label, and emits pressed on click', async () => {
    await setupHarness();
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const button = byTestId(fixture.nativeElement as HTMLElement, 'rm');
    expect(button.getAttribute('aria-label')).toBe('Remove it');
    expect(button.getAttribute('title')).toBe('Remove it');
    expect(button.textContent?.trim()).toBe('');
    expect(button.querySelector('svg')).not.toBeNull();
    button.click();
    expect(fixture.componentInstance.count).toBe(1);
  });
});
