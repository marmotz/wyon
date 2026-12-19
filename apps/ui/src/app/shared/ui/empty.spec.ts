import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { Empty } from './empty';

@Component({ imports: [Empty], template: `<p wyon-empty class="small">Nothing yet</p>` })
class Host {}

describe('Empty', () => {
  it('writes the message in the muted colour and keeps the classes of the place', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const p = fixture.nativeElement.querySelector('p') as HTMLElement;
    expect(p.textContent).toBe('Nothing yet');
    expect([...p.classList].sort()).toEqual(['muted', 'small']);
  });
});
