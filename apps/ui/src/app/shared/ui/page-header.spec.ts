import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { PageHeader } from './page-header';

@Component({
  imports: [PageHeader],
  template: `
    <wyon-page-header heading="Plain" hint="Explained" data-testid="plain" />
    <wyon-page-header heading="Busy" actions data-testid="busy"><button type="button">Go</button></wyon-page-header>
    <wyon-page-header heading="Side" compact data-testid="side"><button type="button">New</button></wyon-page-header>
  `,
})
class Host {}

describe('PageHeader', () => {
  const render = async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    return (id: string) => fixture.nativeElement.querySelector(`[data-testid="${id}"]`) as HTMLElement;
  };

  it('shows the title and its hint', async () => {
    const header = (await render())('plain');
    expect(header.querySelector('h1')!.textContent).toBe('Plain');
    expect(header.querySelector('p')!.textContent).toBe('Explained');
    expect(header.querySelector('div')).toBeNull();
  });

  it('puts the actions on the row of the title', async () => {
    const get = await render();
    expect(get('busy').querySelector('.row.wrap > button')!.textContent).toBe('Go');
    expect(get('busy').querySelector('p')).toBeNull();
    expect(get('side').querySelector('.list-head > button')!.textContent).toBe('New');
  });
});
