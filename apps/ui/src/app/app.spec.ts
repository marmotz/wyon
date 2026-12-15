import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';
import type { WyonApi } from '@wyon/core';
import { App } from './app';

/** The interface under test only uses `openProject`: the rest of the contract is not needed here. */
const fakeApi = (partial: Pick<WyonApi, 'openProject'>): WyonApi => partial as unknown as WyonApi;

describe('App', () => {
  afterEach(() => {
    delete window.wyon;
  });

  it('explains that no project can be opened outside the desktop shell', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="no-shell"]')).not.toBeNull();
    expect((el.querySelector('[data-testid="open"]') as HTMLButtonElement).disabled).toBe(true);
  });

  it('shows the report returned by the shell', async () => {
    window.wyon = fakeApi({
      openProject: async () => ({
        folder: '/p',
        meta: { format: 1, title: 'P', language: 'fr', extra: {}, readIssues: [] },
        sheets: 2,
        texts: 0,
        notes: 0,
        issues: [{ kind: 'missing-reverse', from: 'a', to: 'b' }],
        unreadable: [{ path: 'fiches/x.md', reason: 'no id' }],
        problems: [],
      }),
    });
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    (el.querySelector('[data-testid="open"]') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(el.querySelector('[data-testid="sheets"]')?.textContent).toContain('2 sheets');
    expect(el.querySelector('[data-testid="issues"]')?.textContent).toContain('missing-reverse: a to b');
    expect(el.querySelector('[data-testid="unreadable"]')?.textContent).toContain('fiches/x.md: no id');
  });

  it('keeps the previous report when the dialog is cancelled', async () => {
    let call = 0;
    window.wyon = fakeApi({
      openProject: async () =>
        call++ === 0
          ? { folder: '/p', meta: { format: 1, title: 'P', language: 'fr', extra: {}, readIssues: [] }, sheets: 1, texts: 0, notes: 0, issues: [], unreadable: [], problems: [] }
          : null,
    });
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const open = el.querySelector('[data-testid="open"]') as HTMLButtonElement;
    open.click();
    await fixture.whenStable();
    open.click();
    await fixture.whenStable();
    expect(el.querySelector('[data-testid="folder"]')?.textContent).toBe('/p');
  });
});
