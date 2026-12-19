import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Card } from './card';

@Component({
  imports: [Card],
  template: `
    <div wyon-card data-testid="box">Box</div>
    <article wyon-card variant="plain" data-testid="plain">Plain</article>
    <button type="button" wyon-card variant="interactive" data-testid="choice">Choice</button>
  `,
})
class Host {}

describe('Card', () => {
  it('keeps the native element and marks the variant', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const get = (id: string) => (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${id}"]`)!;
    expect(get('box').textContent).toBe('Box');
    expect(get('box').hasAttribute('data-variant')).toBe(false);
    expect(get('plain').tagName).toBe('ARTICLE');
    expect(get('plain').dataset['variant']).toBe('plain');
    expect(get('choice').dataset['variant']).toBe('interactive');
  });
});
