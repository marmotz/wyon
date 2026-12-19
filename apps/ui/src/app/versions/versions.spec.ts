import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import type { WyonApi } from '@wyon/core';
import { allByTestId, byTestId, chooseOption, selectedValue, setupHarness, textOf } from '../../testing/harness';
import { Notifier } from '../core/util/notifier';
import { VERSIONS_MODE_KEY, Versions } from './versions';

const wait = (ms = 25): Promise<void> => new Promise((r) => setTimeout(r, ms));

const OLD = 'The rain had not stopped for three days.\n\nAlice waited at the window.\n';
const NEW = 'The storm had not stopped for three days.\n\nAlice waited at the door.\n';

function stepping(): () => Date {
  let n = 0;
  return () => new Date(Date.UTC(2026, 11, 15, 10, 0, n++ * 5));
}

async function setup(withText = true) {
  globalThis.localStorage?.removeItem(VERSIONS_MODE_KEY);
  const h = await setupHarness({ project: true, now: stepping() });
  const text = (await h.api.listTexts())[0]!;
  await h.api.saveText(text.id, OLD);
  await h.api.recordTextVersion(text.id);
  await h.api.saveText(text.id, NEW);
  const fixture = TestBed.createComponent(Versions);
  if (withText) {
    fixture.componentRef.setInput('textId', text.id);
  }
  const settle = async (): Promise<void> => {
    await wait();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  await settle();
  return { ...h, api: h.api as WyonApi, text, fixture, el: fixture.nativeElement as HTMLElement, settle };
}

describe('Versions', () => {
  it('asks for a text when none is given', async () => {
    const { el } = await setup(false);
    expect(el.querySelector('[data-testid="versions-pick"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="version-list"]')).toBeNull();
  });

  it('shows the current text in the text menu and goes to the one chosen', async () => {
    const { el, fixture, text } = await setup();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    expect(selectedValue(el, 'version-text')).toBe(text.id);
    expect(byTestId(el, 'version-text').textContent).toContain(text.title || text.id);
    await chooseOption(fixture, el, 'version-text', '');
    expect(navigate).toHaveBeenCalledWith('/versions');
  });

  it('lists the versions with the words added and removed since', async () => {
    const { el } = await setup();
    expect(allByTestId(el, 'version')).toHaveLength(1);
    expect(textOf(el, '[data-testid="version-added"]')).toBe('+2');
    expect(textOf(el, '[data-testid="version-removed"]')).toBe('-2');
  });

  it('says so when the text has no version yet', async () => {
    const h = await setupHarness({ project: true });
    const text = (await h.api.listTexts())[0]!;
    const fixture = TestBed.createComponent(Versions);
    fixture.componentRef.setInput('textId', text.id);
    await wait();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid="versions-empty"]')).not.toBeNull();
  });

  it('shows the blocks of difference side by side, then inline, and remembers the choice', async () => {
    const { el, settle } = await setup();
    byTestId(el, 'version').click();
    await settle();
    expect(el.querySelector('[data-testid="diff-side"]')?.matches('[wyon-card][data-variant="plain"]')).toBe(true);
    const hunks = allByTestId(el, 'hunk');
    expect(hunks.length).toBeGreaterThanOrEqual(2);
    expect(hunks.map((h) => h.textContent).join(' ')).toContain('rain');
    expect(hunks.map((h) => h.textContent).join(' ')).toContain('storm');
    byTestId(el, 'mode-inline').click();
    await settle();
    expect(el.querySelector('[data-testid="diff-inline"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="diff-side"]')).toBeNull();
    expect(globalThis.localStorage?.getItem(VERSIONS_MODE_KEY)).toBe('inline');
    expect(el.querySelectorAll('del[data-testid="hunk-current"]').length).toBeGreaterThan(0);
  });

  it('takes one block of the old version into the current text', async () => {
    const { api, el, text, settle } = await setup();
    byTestId(el, 'version').click();
    await settle();
    const firstTake = allByTestId(el, 'hunk-take')[0]!;
    firstTake.click();
    await settle();
    const body = (await api.getText(text.id)).body;
    expect(body).toContain('The rain had not stopped');
    expect(body).toContain('Alice waited at the door.');
    // the state before is recorded, so the restoration can be undone
    expect(allByTestId(el, 'version').length).toBe(2);
    expect(TestBed.inject(Notifier).notices().some((n) => n.key === 'versions.restored')).toBe(true);
  });

  it('takes the blocks that were ticked, and the whole version at once', async () => {
    const { api, el, text, settle } = await setup();
    byTestId(el, 'version').click();
    await settle();
    expect(byTestId<HTMLButtonElement>(el, 'take-selected').disabled).toBe(true);
    const boxes = allByTestId<HTMLInputElement>(el, 'hunk-choose');
    boxes[boxes.length - 1]!.click();
    await settle();
    expect(byTestId<HTMLButtonElement>(el, 'take-selected').disabled).toBe(false);
    byTestId(el, 'take-selected').click();
    await settle();
    expect((await api.getText(text.id)).body).toContain('Alice waited at the window.');
    expect((await api.getText(text.id)).body).toContain('The storm');
    byTestId(el, 'take-all').click();
    await settle();
    expect((await api.getText(text.id)).body.trim()).toBe(OLD.trim());
    expect(el.querySelector('[data-testid="versions-identical"]')).not.toBeNull();
  });

  it('refuses a stale block with a conflict banner', async () => {
    const { api, el, text, settle } = await setup();
    byTestId(el, 'version').click();
    await settle();
    const stale = allByTestId(el, 'hunk-take');
    await api.saveText(text.id, OLD);
    stale[stale.length - 1]!.click();
    await settle();
    expect(el.querySelector('[data-testid="versions-conflict"]')).not.toBeNull();
    expect((await api.getText(text.id)).body.trim()).toBe(OLD.trim());
    expect(el.querySelector('[data-testid="versions-identical"]')).not.toBeNull();
  });

  it('links to the writing space to edit the current text by hand', async () => {
    const { el, text } = await setup();
    expect(byTestId(el, 'edit-current').getAttribute('href')).toBe(`/writing/${text.id}`);
  });
});
