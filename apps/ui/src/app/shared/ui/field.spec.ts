import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { byTestId, setupHarness } from '../../../testing/harness';
import { Field } from './field';

@Component({
  imports: [Field],
  template: `
    <label wyon-field inline label="Name" hint="Help" data-testid="wrapped"><input type="text" /></label>
    <div wyon-field label="Notes" for="notes" spaced [error]="error()" data-testid="linked"><textarea id="notes"></textarea></div>
    <div wyon-field side label="Theme" data-testid="side"><span></span></div>
  `,
})
class Host {
  readonly error = signal<string | null>(null);
}

async function render() {
  await setupHarness();
  const fixture = TestBed.createComponent(Host);
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  return { fixture, host: fixture.componentInstance, get: (id: string) => byTestId(el, id) };
}

describe('Field', () => {
  it('names a wrapped control with its caption and shows the hint', async () => {
    const { get } = await render();
    const field = get('wrapped') as HTMLLabelElement;
    expect(field.querySelector('span')?.textContent).toBe('Name');
    expect(field.control).toBe(field.querySelector('input'));
    expect(field.querySelector('small')?.textContent).toBe('Help');
    expect(field.hasAttribute('data-spaced')).toBe(false);
    expect(field.hasAttribute('data-inline')).toBe(true);
  });

  it('flags a setting row, caption beside the control', async () => {
    const { get } = await render();
    expect(get('side').hasAttribute('data-side')).toBe(true);
    expect(get('wrapped').hasAttribute('data-side')).toBe(false);
  });

  it('links the caption to the control by id and reflects the error', async () => {
    const { fixture, host, get } = await render();
    const field = get('linked');
    expect(field.querySelector('label')?.control).toBe(field.querySelector('textarea'));
    expect(field.hasAttribute('data-spaced')).toBe(true);
    expect(field.classList.contains('invalid')).toBe(false);
    host.error.set('Bad value');
    await fixture.whenStable();
    expect(field.classList.contains('invalid')).toBe(true);
    expect(field.querySelector('[role="alert"]')?.textContent).toBe('Bad value');
  });
});
