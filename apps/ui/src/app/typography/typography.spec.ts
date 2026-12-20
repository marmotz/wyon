import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { allByTestId, byTestId, chooseOption, fill, selectedValue, setupHarness, textOf } from '../../testing/harness';
import { Notifier } from '../core/util/notifier';
import { Typography } from './typography';

const wait = (ms = 30): Promise<void> => new Promise((r) => setTimeout(r, ms));

async function render(project = false) {
  const h = await setupHarness({ project });
  const fixture = TestBed.createComponent(Typography);
  const settle = async (): Promise<void> => {
    await wait();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  await fixture.whenStable();
  await settle();
  return { ...h, fixture, el: fixture.nativeElement as HTMLElement, settle };
}

const profileKeys = (el: HTMLElement): string[] => allByTestId(el, 'profile').map((p) => p.dataset['key']!);

describe('Typography', () => {
  it('lists the starting profiles of the language packs, and no project section without a project', async () => {
    const { el } = await render();
    expect(profileKeys(el).every((k) => k.startsWith('starter:'))).toBe(true);
    expect(profileKeys(el).length).toBeGreaterThanOrEqual(3);
    expect(el.querySelector('[data-testid="project-profile"]')).toBeNull();
    expect(el.querySelector('[data-testid="profile-form"]')).toBeNull();
  });

  it('shows a starting profile read-only: it can only be duplicated', async () => {
    const { el, settle } = await render();
    allByTestId(el, 'profile').find((p) => p.dataset['key']!.includes('fr'))!.click();
    await settle();
    expect(el.querySelector('[data-testid="readonly-note"]')).not.toBeNull();
    expect(byTestId<HTMLInputElement>(el, 'field-text.quotes.open').disabled).toBe(true);
    expect(byTestId<HTMLInputElement>(el, 'field-text.quotes.open').value).toBe('«');
    expect(el.querySelector('[data-testid="profile-save"]')).toBeNull();
  });

  it('previews the sample text with the rules and layout of the profile, as they are edited', async () => {
    const { el, settle } = await render();
    allByTestId(el, 'profile').find((p) => p.dataset['key']!.includes('fr'))!.click();
    await settle();
    const preview = (): HTMLElement => byTestId(el, 'profile-preview');
    expect(preview().textContent).toContain('—\u00a0Tu viens vraiment\u00a0?');
    expect(preview().textContent).toContain('«\u00a0Retrouve-moi');
    expect(preview().style.textAlign).toBe('justify');
    byTestId(el, 'profile-duplicate').click();
    await settle();
    fill(byTestId(el, 'field-text.ellipsis'), '[...]');
    await settle();
    expect(preview().textContent).toContain('urgent[...]');
  });

  it('samples an English profile with its own quotes', async () => {
    const { el, settle } = await render();
    allByTestId(el, 'profile').find((p) => p.dataset['key']!.includes('en-us'))!.click();
    await settle();
    expect(byTestId(el, 'profile-preview').textContent).toContain('“Meet me at the ‘old lighthouse’');
  });

  it('keeps the name of a starting profile read-only', async () => {
    const { el, settle } = await render();
    allByTestId(el, 'profile')[0]!.click();
    await settle();
    expect(byTestId<HTMLInputElement>(el, 'profile-name').readOnly).toBe(true);
  });

  it('duplicates a starting profile, edits the copy and saves it as a global profile', async () => {
    const { api, el, settle } = await render();
    allByTestId(el, 'profile').find((p) => p.dataset['key']!.includes('fr'))!.click();
    await settle();
    byTestId(el, 'profile-duplicate').click();
    await settle();
    expect(byTestId<HTMLInputElement>(el, 'profile-id').disabled).toBe(false);
    fill(byTestId(el, 'profile-name'), 'Poème');
    fill(byTestId(el, 'profile-id'), 'poeme');
    fill(byTestId(el, 'field-text.ellipsis'), '...');
    fill(byTestId(el, 'field-layout.size'), '26');
    // the French starting profile is justified: the box is ticked, clicking it turns justification off
    expect(byTestId<HTMLInputElement>(el, 'field-layout.justified').checked).toBe(true);
    byTestId<HTMLInputElement>(el, 'field-layout.justified').click();
    await settle();
    byTestId(el, 'profile-form').dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    await settle();
    const saved = (await api.listProfiles()).find((e) => e.source === 'global')!;
    expect(saved.profile).toMatchObject({ id: 'poeme', name: 'Poème', language: 'fr' });
    expect(saved.profile.text.ellipsis).toBe('...');
    expect(saved.profile.text.quotes.open).toBe('«');
    expect(saved.profile.layout).toMatchObject({ size: 26, justified: false });
    expect(profileKeys(el)).toContain('global:poeme');
    expect(byTestId<HTMLInputElement>(el, 'profile-id').disabled).toBe(true);
  });

  it('creates a profile from scratch with a dialogue dash and an optional aside dash', async () => {
    const { api, fixture, el, settle } = await render();
    byTestId(el, 'profile-new').click();
    await settle();
    fill(byTestId(el, 'profile-name'), 'Short story');
    fill(byTestId(el, 'field-text.dialogueDash.char'), '—');
    await settle();
    await chooseOption(fixture, el, 'field-text.dialogueDash.spaceAfter', 'nbsp');
    expect(selectedValue(el, 'field-text.dialogueDash.spaceAfter')).toBe('nbsp');
    fill(byTestId(el, 'field-text.asideDash'), '–');
    byTestId(el, 'profile-form').dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    await settle();
    const saved = (await api.listProfiles()).find((e) => e.profile.id === 'short-story' || e.source === 'global')!;
    expect(saved.profile.text.dialogueDash).toEqual({ char: '—', spaceAfter: 'nbsp' });
    expect(saved.profile.text.asideDash).toBe('–');
    fill(byTestId(el, 'field-text.dialogueDash.char'), '');
    byTestId(el, 'profile-form').dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    await settle();
    expect((await api.listProfiles()).find((e) => e.source === 'global')!.profile.text.dialogueDash).toBeNull();
  });

  it('refuses a profile whose id is not usable and says why', async () => {
    const { api, el, settle } = await render();
    byTestId(el, 'profile-new').click();
    await settle();
    fill(byTestId(el, 'profile-id'), 'not valid / id');
    byTestId(el, 'profile-form').dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    await settle();
    expect((await api.listProfiles()).some((e) => e.source === 'global')).toBe(false);
    expect(TestBed.inject(Notifier).notices().some((n) => n.key === 'error.invalid')).toBe(true);
  });

  it('deletes one of the author profiles, never a starting one', async () => {
    const { api, el, settle } = await render();
    byTestId(el, 'profile-new').click();
    await settle();
    byTestId(el, 'profile-form').dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    await settle();
    expect(byTestId(el, 'profile-delete')).toBeTruthy();
    byTestId(el, 'profile-delete').click();
    await settle();
    expect((await api.listProfiles()).some((e) => e.source === 'global')).toBe(false);
    expect(el.querySelector('[data-testid="profile-form"]')).toBeNull();
    allByTestId(el, 'profile')[0]!.click();
    await settle();
    expect(el.querySelector('[data-testid="profile-delete"]')).toBeNull();
  });

  it('selects the profile of the project on arrival', async () => {
    const { el } = await render(true);
    expect(byTestId(el, 'project-edit').getAttribute('aria-current')).toBe('true');
    expect(byTestId<HTMLInputElement>(el, 'profile-name').value).toBe(textOf(el, '[data-testid="project-profile-name"]'));
  });

  it('shows the profile of the project, then gives the project its own copy of a profile', async () => {
    const { api, el, settle } = await render(true);
    expect(textOf(el, '[data-testid="project-embedded"]')).toBe('starting profile of the language');
    allByTestId(el, 'profile').find((p) => p.dataset['key']!.includes('en-gb'))!.click();
    await settle();
    byTestId(el, 'profile-use').click();
    await settle();
    const project = await api.getProjectProfile();
    expect(project.embedded).toBe(true);
    expect(project.profile.language).toBe('en-GB');
    expect(textOf(el, '[data-testid="project-embedded"]')).toBe("project's own copy");
  });

  it('edits the copy of the project without touching the global profile', async () => {
    const { api, el, settle } = await render(true);
    byTestId(el, 'project-edit').click();
    await settle();
    fill(byTestId(el, 'field-text.ellipsis'), '[...]');
    byTestId(el, 'profile-form').dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    await settle();
    expect((await api.getProjectProfile())).toMatchObject({ embedded: true, profile: { text: { ellipsis: '[...]' } } });
    expect((await api.listProfiles()).every((e) => e.profile.text.ellipsis !== '[...]')).toBe(true);
    byTestId(el, 'project-remove').click();
    await settle();
    expect((await api.getProjectProfile()).embedded).toBe(false);
    expect(el.querySelector('[data-testid="project-remove"]')).toBeNull();
    expect(el.querySelector('[data-testid="profile-form"]')).toBeNull();
  });
});
