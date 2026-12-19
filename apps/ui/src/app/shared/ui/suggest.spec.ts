import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { Suggest } from './suggest';

@Component({
  imports: [Suggest],
  template: `
    <wyon-suggest [suggestions]="['Anna', 'Bruno', 'Annette']">
      <input type="text" value="Bruno" (change)="changes.push(val($event))" (keydown)="keys.push($event.key)" />
    </wyon-suggest>
  `,
})
class Host {
  readonly changes: string[] = [];
  readonly keys: string[] = [];
  val(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }
}

describe('Suggest', () => {
  let fixture: ReturnType<typeof TestBed.createComponent<Host>>;
  let field: HTMLInputElement;

  const options = () => [...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('[role=option]')];
  const labels = () => options().map((o) => o.textContent?.trim());
  const press = async (key: string) => {
    field.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    await fixture.whenStable();
  };
  const type = async (text: string) => {
    field.value = text;
    field.dispatchEvent(new Event('input', { bubbles: true }));
    await fixture.whenStable();
  };

  beforeEach(async () => {
    fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    field = (fixture.nativeElement as HTMLElement).querySelector('input')!;
    field.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    await fixture.whenStable();
  });

  it('shows everything on focus, then filters what is typed', async () => {
    expect(labels()).toEqual(['Anna', 'Bruno', 'Annette']);
    await type('ann');
    expect(labels()).toEqual(['Anna', 'Annette']);
    await type('zzz');
    expect(options()).toEqual([]);
  });

  it('draws the typed part in bold, ignoring case and accents', async () => {
    await type('ÀNN');
    expect(labels()).toEqual(['Anna', 'Annette']);
    expect(options()[0]!.querySelector('strong')?.textContent).toBe('Ann');
  });

  it('writes the clicked suggestion in the field, once, and closes', async () => {
    options()[0]!.click();
    await fixture.whenStable();
    expect(field.value).toBe('Anna');
    expect(fixture.componentInstance.changes).toEqual(['Anna']);
    expect(options()).toEqual([]);
  });

  it('picks with the arrows and Enter, which the field then does not see', async () => {
    await press('ArrowDown');
    await press('ArrowDown');
    expect(field.getAttribute('aria-activedescendant')).toBe(options()[1]!.id);
    await press('Enter');
    expect(field.value).toBe('Bruno');
    expect(fixture.componentInstance.keys).toEqual(['ArrowDown', 'ArrowDown']);
  });

  it('leaves Enter to the field while nothing is highlighted', async () => {
    await press('Enter');
    expect(fixture.componentInstance.keys).toEqual(['Enter']);
    expect(fixture.componentInstance.changes).toEqual([]);
  });

  it('closes on Escape and on leaving the field', async () => {
    await press('Escape');
    expect(options()).toEqual([]);
    expect(fixture.componentInstance.keys).toEqual([]);
    await press('ArrowDown');
    expect(options()).toHaveLength(3);
    field.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    await fixture.whenStable();
    expect(options()).toEqual([]);
  });
});
