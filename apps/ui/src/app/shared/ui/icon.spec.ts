import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { ICONS, Icon } from './icon';

@Component({
  imports: [Icon],
  template: `
    <svg wyon-icon name="pin" class="extra" data-testid="named"></svg>
    <svg wyon-icon d="M1 1h2" thickness="2.5" width="16" data-testid="custom"></svg>
  `,
})
class Host {}

describe('Icon', () => {
  const render = async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    return (id: string) => fixture.nativeElement.querySelector(`[data-testid="${id}"]`) as SVGElement;
  };

  it('draws a shape of the catalogue on the native svg', async () => {
    const svg = (await render())('named');
    expect(svg.querySelector('path')!.getAttribute('d')).toBe(ICONS.pin);
    expect(svg.querySelector('path')!.namespaceURI).toBe('http://www.w3.org/2000/svg');
    expect(svg.getAttribute('viewBox')).toBe('0 0 24 24');
    expect(svg.getAttribute('stroke-width')).toBe('1.7');
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(svg.classList.contains('extra')).toBe(true);
  });

  it('draws a given path with a given stroke and keeps the attributes of the context', async () => {
    const svg = (await render())('custom');
    expect(svg.querySelector('path')!.getAttribute('d')).toBe('M1 1h2');
    expect(svg.getAttribute('stroke-width')).toBe('2.5');
    expect(svg.getAttribute('stroke')).toBe('currentColor');
    expect(svg.getAttribute('width')).toBe('16');
  });
});
