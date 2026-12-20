import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { allByTestId, byTestId, fill, setupHarness } from '../../testing/harness';
import { TagsInput } from './tags-input';

@Component({
  imports: [TagsInput],
  template: `<wyon-tags-input [tags]="tags()" [suggestions]="['hero', 'villain']" (tagsChange)="tags.set($event)" />`,
})
class Host {
  readonly tags = signal<string[]>(['hero']);
}

async function render() {
  await setupHarness();
  const fixture = TestBed.createComponent(Host);
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  const key = async (name: string) => {
    const event = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true });
    byTestId(el, 'tags').dispatchEvent(event);
    await fixture.whenStable();
    return event;
  };
  return { fixture, el, key, host: fixture.componentInstance };
}

describe('TagsInput', () => {
  it('shows the tags as chips', async () => {
    const { el } = await render();
    expect(allByTestId(el, 'tag-chip').map((c) => c.textContent!.replace('×', '').trim())).toEqual(['hero']);
    expect(allByTestId(el, 'tag-chip')[0]!.classList.contains('tag')).toBe(true);
  });

  it('creates a tag with Enter, ignores duplicates and strips a leading #', async () => {
    const { fixture, key, host, el } = await render();
    fill(byTestId(el, 'tags'), '#lead');
    await key('Enter');
    expect(host.tags()).toEqual(['hero', 'lead']);
    fill(byTestId(el, 'tags'), 'lead');
    await key('Enter');
    expect(host.tags()).toEqual(['hero', 'lead']);
    expect((byTestId(el, 'tags') as HTMLInputElement).value).toBe('');
    fixture.destroy();
  });

  it('creates tags with a comma or with Tab when something is typed, and lets Tab move on when empty', async () => {
    const { key, host, el } = await render();
    fill(byTestId(el, 'tags'), 'a, b');
    expect((await key(',')).defaultPrevented).toBe(true);
    expect(host.tags()).toEqual(['hero', 'a', 'b']);
    fill(byTestId(el, 'tags'), 'c');
    expect((await key('Tab')).defaultPrevented).toBe(true);
    expect(host.tags()).toEqual(['hero', 'a', 'b', 'c']);
    expect((await key('Tab')).defaultPrevented).toBe(false);
  });

  it('removes the last tag with Backspace on an empty field and any tag with its button', async () => {
    const { fixture, key, host, el } = await render();
    host.tags.set(['a', 'b', 'c']);
    await fixture.whenStable();
    await key('Backspace');
    expect(host.tags()).toEqual(['a', 'b']);
    allByTestId(el, 'tag-remove')[0]!.click();
    await fixture.whenStable();
    expect(host.tags()).toEqual(['b']);
  });

  it('offers the tags not yet used as suggestions and creates the picked one', async () => {
    const { fixture, host, el } = await render();
    el.querySelector('input')!.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    await fixture.whenStable();
    const offered = allByTestId(el, 'suggestion');
    expect(offered.map((o) => o.textContent?.trim())).toEqual(['villain']);
    offered[0]!.click();
    await fixture.whenStable();
    expect(host.tags()).toContain('villain');
    expect(el.querySelector('input')!.value).toBe('');
    expect(el.querySelector('datalist')).toBeNull();
  });
});
