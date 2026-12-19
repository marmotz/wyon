import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { byTestId, setupHarness } from '../../../testing/harness';
import { Confirm } from './confirm';
import { DeleteButton } from './delete-button';

@Component({
  imports: [Confirm, DeleteButton],
  template: `
    <wyon-delete-button label="Delete" testId="trigger" popup="dialog" [expanded]="confirm.isOpen()" (pressed)="confirm.open($event)" />
    <wyon-confirm #confirm testId="ok" message="Sure?" confirmLabel="Delete it" (confirmed)="count.set(count() + 1)" />
  `,
})
class Host {
  readonly count = signal(0);
}

describe('Confirm', () => {
  it('opens under its trigger, confirms on the danger button and closes on cancel', async () => {
    await setupHarness();
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const trigger = byTestId(el, 'trigger');
    const popover = el.querySelector<HTMLElement>('[role="alertdialog"]')!;
    expect(trigger.getAttribute('aria-expanded')).toBe('false');

    trigger.click();
    await fixture.whenStable();
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(popover.style.top).not.toBe('');
    expect(popover.querySelector('p')?.textContent).toBe('Sure?');

    byTestId(el, 'ok').click();
    expect(fixture.componentInstance.count()).toBe(1);

    popover.querySelector('button')!.click();
    await fixture.whenStable();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
  });
});
