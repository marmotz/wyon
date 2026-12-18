import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { ProjectState } from '../core/project/project-state';
import { byTestId, chooseOption, fill, setupHarness } from '../../testing/harness';
import { ProjectSettingsForm } from './project-settings-form';

const wait = (ms = 25): Promise<void> => new Promise((r) => setTimeout(r, ms));

async function render() {
  const h = await setupHarness({ project: true });
  const fixture = TestBed.createComponent(ProjectSettingsForm);
  await fixture.whenStable();
  await wait();
  await fixture.whenStable();
  return { ...h, fixture, el: fixture.nativeElement as HTMLElement };
}

describe('ProjectSettingsForm', () => {
  it('edits the project settings and clears the author', async () => {
    const { api, fixture, el } = await render();
    expect(byTestId<HTMLInputElement>(el, 'project-title').value).toBe('Demo project');
    fill(byTestId(el, 'project-title'), 'Renamed', 'change');
    await chooseOption(fixture, el, 'work-language', 'en-US');
    await chooseOption(fixture, el, 'footnotes', 'book-end');
    fill(byTestId(el, 'author'), 'A. Writer', 'change');
    await wait(60);
    await fixture.whenStable();
    expect(await api.getProjectSettings()).toMatchObject({ title: 'Renamed', language: 'en-US', footnotes: 'book-end', author: 'A. Writer' });
    fill(byTestId(el, 'author'), '', 'change');
    await wait();
    expect((await api.getProjectSettings()).author).toBeUndefined();
  });

  it('ignores an empty title and keeps the current one', async () => {
    const { api, fixture, el } = await render();
    fill(byTestId(el, 'project-title'), '   ', 'change');
    await wait(60);
    await fixture.whenStable();
    expect((await api.getProjectSettings()).title).toBe('Demo project');
    expect(TestBed.inject(ProjectState).project()?.meta.title).toBe('Demo project');
    expect(byTestId<HTMLInputElement>(el, 'project-title').value).toBe('Demo project');
  });

  it('updates the open project title after a rename', async () => {
    const { fixture, el } = await render();
    fill(byTestId(el, 'project-title'), 'Renamed', 'change');
    await wait(60);
    await fixture.whenStable();
    expect(TestBed.inject(ProjectState).project()?.meta.title).toBe('Renamed');
  });

  it('shows the project folder below the fields', async () => {
    const { el } = await render();
    const folder = TestBed.inject(ProjectState).project()?.folder;
    expect(folder).toBeTruthy();
    expect(el.querySelector('p.muted.small')?.textContent).toContain(folder);
  });

  it('lays the fields out on rows: title, author and language, footnotes with the folder on the right', async () => {
    const { el } = await render();
    const rows = Array.from(el.querySelectorAll('.settings-row'));
    const ids = (row: Element) => Array.from(row.querySelectorAll('[data-testid]')).map((n) => n.getAttribute('data-testid'));
    expect(rows.map(ids)).toEqual([['project-title'], ['author', 'work-language'], ['footnotes', 'project-folder']]);
    expect(rows[2].lastElementChild?.getAttribute('data-testid')).toBe('project-folder');
  });
});
