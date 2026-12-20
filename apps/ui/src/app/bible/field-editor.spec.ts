import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { SHEET_FIELDS, type FieldDef, type SheetSummary, type TextSummary } from '@wyon/core';
import { describe, expect, it } from 'vitest';
import { allByTestId, byTestId, chooseOption, fill, setupHarness } from '../../testing/harness';
import { FieldEditor } from './field-editor';

const def = (type: 'character' | 'place' | 'organization' | 'documentation' | 'event', name: string): FieldDef => SHEET_FIELDS[type].find((f) => f.name === name)!;
const sheets: SheetSummary[] = [
  { id: 's1', type: 'place', title: 'Town', tags: [], path: 'a' },
  { id: 's2', type: 'character', title: 'Eve', tags: [], path: 'b' },
  { id: 's3', type: 'character', title: 'Cat', tags: [], path: 'd' },
];
/** Labels of the options of the open drop-down with that test id. */
const optionLabels = (el: HTMLElement, testId: string): (string | undefined)[] =>
  [...el.querySelectorAll(`[data-testid^="${testId}-"]`)].map((o) => o.textContent?.trim());
const texts: TextSummary[] = [{ id: 't1', title: 'Chapter', placed: true, path: 'c' }];

@Component({
  imports: [FieldEditor],
  template: `<wyon-field-editor [def]="def" [value]="value()" [sheets]="sheets" [texts]="texts" selfId="s2" [problem]="problem" (valueChange)="changed($event)" />`,
})
class Host {
  def: FieldDef = def('character', 'role');
  readonly value = signal<unknown>(undefined);
  sheets = sheets;
  texts = texts;
  problem: string | null = null;
  emitted: unknown[] = [];
  changed(v: unknown): void {
    this.emitted.push(v);
    this.value.set(v);
  }
}

async function render(field: FieldDef, value?: unknown, problem: string | null = null) {
  await setupHarness();
  const fixture = TestBed.createComponent(Host);
  Object.assign(fixture.componentInstance, { def: field, problem });
  fixture.componentInstance.value.set(value);
  await fixture.whenStable();
  return { fixture, host: fixture.componentInstance, el: fixture.nativeElement as HTMLElement };
}

describe('FieldEditor', () => {
  it('edits a text field and reports an empty value as undefined', async () => {
    const { host, fixture, el } = await render(def('character', 'role'), 'Hero');
    const area = el.querySelector('textarea')!;
    expect(area.value).toBe('Hero');
    fill(area, 'Villain');
    fill(area, '');
    await fixture.whenStable();
    expect(host.emitted).toEqual(['Villain', undefined]);
  });

  it('keeps free typing for dates (partial dates too) and offers a calendar for full ones', async () => {
    const { host, fixture, el } = await render(def('character', 'birthDate'), '1987-04');
    const text = el.querySelector<HTMLInputElement>('input[type="text"]')!;
    const native = byTestId<HTMLInputElement>(el, 'date-native');
    expect(text.value).toBe('04/1987');
    expect(native.value).toBe('');
    fill(text, '1987');
    await fixture.whenStable();
    expect(host.emitted).toEqual(['1987']);
    native.value = '1987-04-12';
    native.dispatchEvent(new Event('change', { bubbles: true }));
    await fixture.whenStable();
    expect(host.emitted).toEqual(['1987', '1987-04-12']);
    expect(text.value).toBe('12/04/1987');
    expect(native.value).toBe('1987-04-12');
    expect(byTestId(el, 'date-pick')).toBeTruthy();
  });

  it('shows and reads dates in the order of the interface language', async () => {
    const { host, fixture, el } = await render(def('character', 'birthDate'), '1987-04-12');
    const text = el.querySelector<HTMLInputElement>('input[type="text"]')!;
    expect(text.placeholder).toBe('31/12/2026');
    expect(text.value).toBe('12/04/1987');
    fill(text, '03/05/1990');
    await fixture.whenStable();
    expect(host.emitted).toEqual(['1990-05-03']);
    fill(text, 'soon');
    await fixture.whenStable();
    expect(host.emitted).toEqual(['1990-05-03', 'soon']);
  });

  it('shows a problem in red on the field', async () => {
    const { el } = await render(def('character', 'birthDate'), 'soon', 'Invalid value');
    expect(byTestId(el, 'field-birthDate').classList.contains('invalid')).toBe(true);
    expect(byTestId(el, 'field-problem').textContent).toContain('Invalid value');
  });

  it('picks one sheet, without offering the sheet being edited', async () => {
    const { host, fixture, el } = await render(def('place', 'parent'));
    byTestId(el, 'f-parent').click();
    await fixture.whenStable();
    const options = optionLabels(el, 'f-parent');
    expect(options).toContain('Town');
    expect(options).not.toContain('Eve');
    byTestId(el, 'f-parent-s1').click();
    await fixture.whenStable();
    expect(host.emitted).toEqual(['s1']);
  });

  it('manages a list of sheets: add, then remove', async () => {
    const { host, fixture, el } = await render(def('organization', 'members'), ['s1']);
    expect(el.querySelector('.removable')?.textContent).toContain('Town');
    await chooseOption(fixture, el, 'multi-add', 's3');
    expect(host.emitted.at(-1)).toEqual(['s1', 's3']);
    byTestId(el, 'multi-remove').click();
    await fixture.whenStable();
    byTestId(el, 'multi-remove').click();
    await fixture.whenStable();
    expect(host.emitted.at(-1)).toBeUndefined();
  });

  it('offers sheets and texts for timeline relations', async () => {
    const { fixture, el } = await render(def('event', 'after'));
    byTestId(el, 'multi-add').click();
    await fixture.whenStable();
    const options = optionLabels(el, 'multi-add');
    expect(options).toEqual(expect.arrayContaining(['Town', 'Chapter']));
  });

  it('picks a value of an enum', async () => {
    const { host, fixture, el } = await render(def('documentation', 'docType'));
    await chooseOption(fixture, el, 'f-docType', 'research');
    expect(host.emitted).toEqual(['research']);
  });

  it('edits paths one per line', async () => {
    const { host, fixture, el } = await render(def('documentation', 'media'), ['a.png']);
    expect(el.querySelector('textarea')!.value).toBe('a.png');
    fill(el.querySelector('textarea')!, 'a.png\n\nb.mp3 ');
    await fixture.whenStable();
    expect(host.emitted).toEqual([['a.png', 'b.mp3']]);
  });

  it('takes the context of an identity and of a nickname in a text area', async () => {
    const { host, fixture, el } = await render(def('character', 'identities'));
    byTestId(el, 'identity-add').click();
    await fixture.whenStable();
    byTestId(el, 'nickname-add').click();
    await fixture.whenStable();
    expect(byTestId(el, 'identity-context').tagName).toBe('TEXTAREA');
    fill(byTestId(el, 'identity-context'), 'Borrowed\nidentity');
    await fixture.whenStable();
    fill(byTestId(el, 'nickname-context'), 'At work');
    await fixture.whenStable();
    expect(host.value()).toEqual([{ firstName: '', context: 'Borrowed\nidentity', nicknames: [{ name: '', context: 'At work' }] }]);
  });

  it('edits character identities with nicknames and their context', async () => {
    const { host, fixture, el } = await render(def('character', 'identities'));
    byTestId(el, 'identity-add').click();
    await fixture.whenStable();
    fill(byTestId(el, 'identity-first'), 'Robert');
    await fixture.whenStable();
    byTestId(el, 'nickname-add').click();
    await fixture.whenStable();
    const nick = el.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('.nick input, .nick textarea');
    fill(nick[0]!, 'Bobby');
    await fixture.whenStable();
    fill(nick[1]!, 'close friends');
    await fixture.whenStable();
    expect(host.emitted.at(-1)).toEqual([{ firstName: 'Robert', nicknames: [{ name: 'Bobby', context: 'close friends' }] }]);
    expect(allByTestId(el, 'identity')).toHaveLength(1);
    const nickRemove = byTestId(el, 'nickname-remove');
    expect(nickRemove.querySelector('svg')).toBeTruthy();
    expect(nickRemove.getAttribute('aria-label')).toBe('Delete the nickname');
    expect(nickRemove.title).toBe('Delete the nickname');
    expect(byTestId(el, 'identity-remove').getAttribute('aria-label')).toBe('Delete the identity');
    expect(byTestId(el, 'identity-remove').title).toBe('Delete the identity');
    expect(byTestId(el, 'identity-remove').textContent?.trim()).toBe('');
    nickRemove.click();
    await fixture.whenStable();
    expect(host.emitted.at(-1)).toEqual([{ firstName: 'Robert' }]);
    const actions = byTestId(el, 'identity-remove').closest('.identity-actions')!;
    expect(actions).toBeTruthy();
    expect(actions.lastElementChild).toBe(byTestId(el, 'identity-remove').closest('wyon-delete-button'));
    byTestId(el, 'identity-remove').click();
    await fixture.whenStable();
    expect(host.emitted.at(-1)).toBeUndefined();
  });
});
