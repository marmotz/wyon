import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { byTestId, setupHarness } from '../../../testing/harness';
import { Checkbox } from './checkbox';

@Component({
  imports: [Checkbox],
  template: `
    <wyon-checkbox row small testId="box" name="ann" [checked]="checked()" [disabled]="disabled()" (checkedChange)="changes.push($event)">Text</wyon-checkbox>
    <wyon-checkbox ariaLabel="Choose" testId="bare" [indeterminate]="true" />
  `,
})
class Host {
  readonly checked = signal(false);
  readonly disabled = signal(false);
  readonly changes: boolean[] = [];
}

async function render() {
  await setupHarness();
  const fixture = TestBed.createComponent(Host);
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  return { fixture, host: fixture.componentInstance, get: (id: string) => byTestId(el, id) as HTMLInputElement };
}

describe('Checkbox', () => {
  it('reports each change of the native box, which its text also toggles', async () => {
    const { host, get } = await render();
    const box = get('box');
    expect(box.dataset['name']).toBe('ann');
    expect(box.closest('label')?.className).toBe('row small');
    box.closest('label')?.click();
    box.click();
    expect(host.changes).toEqual([true, false]);
  });

  it('follows checked, disabled and indeterminate, and takes a name for a box without text', async () => {
    const { fixture, host, get } = await render();
    host.checked.set(true);
    host.disabled.set(true);
    await fixture.whenStable();
    expect(get('box').checked).toBe(true);
    expect(get('box').disabled).toBe(true);
    expect(get('bare').indeterminate).toBe(true);
    expect(get('bare').getAttribute('aria-label')).toBe('Choose');
    expect(get('bare').closest('label')?.className).toBe('alone');
  });
});
