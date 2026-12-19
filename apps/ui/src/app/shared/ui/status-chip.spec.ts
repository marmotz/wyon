import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { StatusChip } from './status-chip';

@Component({ imports: [StatusChip], template: '<span wyon-status-chip [color]="color()">Draft</span>' })
class Host {
  readonly color = signal<string | null>('blue');
}

describe('StatusChip', () => {
  it('carries the status colour, or none', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const chip = (fixture.nativeElement as HTMLElement).querySelector('span')!;
    expect(chip.className).toBe('chip status');
    expect(chip.getAttribute('data-color')).toBe('blue');
    fixture.componentInstance.color.set(null);
    await fixture.whenStable();
    expect(chip.hasAttribute('data-color')).toBe(false);
  });
});
