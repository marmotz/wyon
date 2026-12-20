import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { Tooltip } from './tooltip';

describe('Tooltip', () => {
  it('shows its text at the given point, above it', async () => {
    const fixture = TestBed.createComponent(Tooltip);
    fixture.componentRef.setInput('text', '12 words');
    fixture.componentRef.setInput('x', 40);
    fixture.componentRef.setInput('y', 20);
    fixture.componentRef.setInput('align', 25);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toBe('12 words');
    expect(el.getAttribute('role')).toBe('tooltip');
    expect(el.style.left).toBe('40px');
    expect(el.style.top).toBe('20px');
    expect(el.style.transform).toContain('-25%');
  });
});
