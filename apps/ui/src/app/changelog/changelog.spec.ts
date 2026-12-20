import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { allByTestId, byTestId, setupHarness } from '../../testing/harness';
import { CHANGELOG_JOURNAL, ChangelogState } from './changelog-state';
import { Changelog } from './changelog';
import type { ChangelogEntry, ChangelogVersion } from './journal.generated';

const entry = (type: ChangelogEntry['type'], text: string): ChangelogEntry => ({ type, en: `EN ${text}`, fr: `FR ${text}` });
const JOURNAL: ChangelogVersion[] = [
  { version: '1.0.0', date: '2026-03-02', entries: [...[1, 2, 3, 4, 5, 6].map((n) => entry('fix', `fix ${n}`)), entry('breaking', 'gone'), entry('feature', '**new** [link](https://example.com)')] },
  { version: '0.2.0', date: '2026-02-01', entries: [entry('fix', 'small')] },
  { version: '0.1.0', date: '2026-01-01', entries: [entry('feature', 'first')] },
];

async function render(options: { language?: string; journal?: ChangelogVersion[]; unseen?: string[] } = {}) {
  await setupHarness({ language: options.language, providers: [{ provide: CHANGELOG_JOURNAL, useValue: options.journal ?? JOURNAL }] });
  TestBed.inject(ChangelogState).unseen.set(options.unseen ?? []);
  const fixture = TestBed.createComponent(Changelog);
  await fixture.whenStable();
  return { fixture, el: fixture.nativeElement as HTMLElement };
}

const opened = (el: HTMLElement): string[] => allByTestId(el, 'version-toggle').map((b) => b.getAttribute('aria-expanded')!);

describe('Changelog', () => {
  it('lists the versions, newest first, with only the current one unfolded', async () => {
    const { el } = await render();
    expect(allByTestId(el, 'changelog-version').map((v) => v.dataset['version'])).toEqual(['1.0.0', '0.2.0', '0.1.0']);
    expect(opened(el)).toEqual(['true', 'false', 'false']);
  });

  it('unfolds the unseen versions and folds on demand', async () => {
    const { el, fixture } = await render({ unseen: ['1.0.0', '0.2.0'] });
    expect(opened(el)).toEqual(['true', 'true', 'false']);
    allByTestId(el, 'version-toggle')[0]!.click();
    await fixture.whenStable();
    expect(opened(el)).toEqual(['false', 'true', 'false']);
  });

  it('puts breaking changes in a warning, features first and folds many fixes', async () => {
    const { el, fixture } = await render();
    expect(byTestId(el, 'changelog-breaking').textContent).toContain('EN gone');
    expect(byTestId(el, 'changelog-breaking').dataset['variant']).toBe('warn');
    expect(allByTestId(el, 'changelog-group').map((g) => g.dataset['type'])).toEqual(['feature', 'fix']);
    expect(el.querySelector('strong')?.textContent).toBe('new');
    expect(el.textContent).toContain('link');
    expect(el.querySelector('a')).toBeNull();
    expect(el.textContent).not.toContain('EN fix 1');
    byTestId(el, 'show-fixes').click();
    await fixture.whenStable();
    expect(el.textContent).toContain('EN fix 6');
  });

  it('shows the French texts for a French interface', async () => {
    const { el } = await render({ language: 'fr' });
    expect(el.textContent).toContain('FR gone');
    expect(el.textContent).not.toContain('EN gone');
  });

  it('says so when nothing was released', async () => {
    const { el } = await render({ journal: [] });
    expect(byTestId(el, 'changelog-empty')).toBeTruthy();
  });
});
