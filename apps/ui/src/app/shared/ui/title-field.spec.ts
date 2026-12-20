import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { byTestId } from '../../../testing/harness';
import { TitleField } from './title-field';

@Component({
  imports: [TitleField],
  template: `<wyon-title-field label="Title" placeholder="Untitled" testId="name" [value]="value()" (valueChange)="typed.push($event)" (committed)="done.push($event)" />`,
})
class Host {
  readonly value = signal('Alice');
  readonly typed: string[] = [];
  readonly done: string[] = [];
}

describe('TitleField', () => {
  const render = async () => {
    const fixture = TestBed.createComponent(Host);
    document.body.append(fixture.nativeElement as HTMLElement);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    return { host: fixture.componentInstance, el, input: byTestId<HTMLInputElement>(el, 'name') };
  };

  it('names the field and reports typing and leaving', async () => {
    const { host, input } = await render();
    expect(input.value).toBe('Alice');
    expect(input.getAttribute('aria-label')).toBe('Title');
    expect(input.placeholder).toBe('Untitled');
    input.value = 'Bob';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    expect(host.typed).toEqual(['Bob']);
    expect(host.done).toEqual(['Bob']);
  });

  it('has a decorative pencil, and a click on it edits with the caret at the end', async () => {
    const { el, input } = await render();
    const icon = byTestId(el, 'title-edit-icon');
    expect(icon.getAttribute('aria-hidden')).toBe('true');
    expect(icon.parentElement!.classList).toContain('title-field');
    input.setSelectionRange(0, 0);
    icon.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(document.activeElement).toBe(input);
    expect(input.selectionStart).toBe(5);
    el.remove();
  });

  it('cannot be edited and shows no pencil when read-only', async () => {
    const fixture = TestBed.createComponent(TitleField);
    fixture.componentRef.setInput('label', 'Title');
    fixture.componentRef.setInput('readOnly', true);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('input')!.readOnly).toBe(true);
    expect(el.querySelector('[data-testid="title-edit-icon"]')).toBeNull();
  });
});
