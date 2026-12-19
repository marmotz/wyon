import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { byTestId, setupHarness } from '../../../testing/harness';
import { DateField } from './date-field';

@Component({
  imports: [DateField],
  template: `<wyon-date-field [value]="value()" inputId="d" testId="day" (valueChange)="typed.push($event)" (committed)="done.push($event)" />`,
})
class Host {
  readonly value = signal('2026-03-12');
  readonly typed: string[] = [];
  readonly done: string[] = [];
}

describe('DateField', () => {
  const render = async () => {
    await setupHarness({ language: 'fr' });
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    return { host: fixture.componentInstance, text: byTestId<HTMLInputElement>(el, 'day'), native: byTestId<HTMLInputElement>(el, 'date-native') };
  };

  it('shows the stored date the way the language writes it and reports the stored form', async () => {
    const { host, text } = await render();
    expect(text.value).toBe('12/03/2026');
    expect(text.id).toBe('d');
    text.value = '01/04/2026';
    text.dispatchEvent(new Event('input'));
    expect(host.typed).toEqual(['2026-04-01']);
    expect(host.done).toEqual([]);
    text.dispatchEvent(new Event('change'));
    expect(host.done).toEqual(['2026-04-01']);
  });

  it('reports a day picked in the calendar once on each output', async () => {
    const { host, native } = await render();
    native.value = '2026-05-02';
    native.dispatchEvent(new Event('input', { bubbles: true }));
    native.dispatchEvent(new Event('change', { bubbles: true }));
    expect(host.typed).toEqual(['2026-05-02']);
    expect(host.done).toEqual(['2026-05-02']);
  });

  it('rewrites a date typed without separators once the field is left', async () => {
    const { host, text } = await render();
    text.value = '13022026';
    text.dispatchEvent(new Event('change', { bubbles: true }));
    expect(text.value).toBe('13/02/2026');
    expect(host.done.at(-1)).toBe('2026-02-13');
  });
});
