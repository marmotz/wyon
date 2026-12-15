import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { provideCommands, CommandRegistry } from '../core/commands/command-registry';
import { ProjectState } from '../core/project/project-state';
import { FeedbackStore } from '../feedback/feedback-store';
import { setupHarness, waitFor } from '../../testing/harness';
import { reviewed } from '../../testing/reviewed-project';
import { createWordDesk } from '../../testing/word-desk';
import { ExportStore } from './export-store';
import { exchangeCommands } from './exchange-commands';

const wait = (ms = 30): Promise<void> => new Promise((r) => setTimeout(r, ms));

describe('exchangeCommands', () => {
  it('registers the import, the feedback moves and the export, with the palette group', async () => {
    await setupHarness({ project: true, providers: [provideCommands(exchangeCommands)] });
    const registry = TestBed.inject(CommandRegistry);
    registry.init();
    expect(['feedback.import', 'feedback.next', 'feedback.previous', 'feedback.accept', 'feedback.refuse', 'export.run'].every((id) => registry.get(id))).toBe(true);
    expect(registry.get('feedback.import')!.groupKey).toBe('cmd.group.exchange');
    expect(registry.shortcutOf('feedback.next')).toBe('Alt+ArrowDown');
  });

  it('is disabled without a project, and the screen commands only on their screen', async () => {
    await setupHarness({ providers: [provideCommands(exchangeCommands)] });
    const registry = TestBed.inject(CommandRegistry);
    registry.init();
    const ours = (): string[] => registry.available().map((c) => c.id).filter((id) => /^(feedback|export)\./.test(id));
    expect(ours()).toEqual([]);
    await TestBed.inject(ProjectState).open();
    expect(ours()).toEqual(['feedback.import']);
  });

  it('imports a Word file from the palette and opens the feedback screen', async () => {
    const { desk } = { desk: createWordDesk() };
    const h = await setupHarness({ project: true, ...desk.options, routes: [{ path: 'feedback', children: [] }], providers: [provideCommands(exchangeCommands)] });
    await desk.review(h.api, async () => undefined);
    const registry = TestBed.inject(CommandRegistry);
    registry.init();
    await registry.run('feedback.import');
    expect(TestBed.inject(Router).url).toBe('/feedback');
    expect(TestBed.inject(FeedbackStore).rounds()).toHaveLength(1);
  });

  it('stays where it is when the import is cancelled', async () => {
    const desk = createWordDesk();
    await setupHarness({ project: true, ...desk.options, routes: [{ path: 'feedback', children: [] }], providers: [provideCommands(exchangeCommands)] });
    const registry = TestBed.inject(CommandRegistry);
    registry.init();
    await registry.run('feedback.import');
    expect(TestBed.inject(Router).url).toBe('/');
  });

  it('moves through, accepts and refuses feedback while the feedback screen is open', async () => {
    const { store } = await reviewed(undefined, { providers: [provideCommands(exchangeCommands)] });
    const registry = TestBed.inject(CommandRegistry);
    registry.init();
    await store.importWord();
    const router = TestBed.inject(Router);
    expect(registry.get('feedback.next')!.enabled!()).toBe(false);
    Object.defineProperty(router, 'url', { get: () => '/feedback' });
    const [first, second] = store.items();
    expect(store.selectedId()).toBe(first!.id);
    await registry.run('feedback.next');
    expect(store.selectedId()).toBe(second!.id);
    await registry.run('feedback.previous');
    expect(store.selectedId()).toBe(first!.id);
    await registry.run('feedback.refuse');
    expect(store.items().find((i) => i.id === first!.id)?.status).toBe('refused');
    expect(registry.get('feedback.accept')!.enabled!()).toBe(false);
    store.select(second!.id);
    await registry.run('feedback.accept');
    expect(store.items().find((i) => i.id === second!.id)?.status).toBe('accepted');
  });

  it('exports from the palette with the options of the screen', async () => {
    const desk = createWordDesk();
    const h = await setupHarness({ project: true, ...desk.options, providers: [provideCommands(exchangeCommands)] });
    const registry = TestBed.inject(CommandRegistry);
    registry.init();
    const store = TestBed.inject(ExportStore);
    await store.load();
    await wait();
    const router = TestBed.inject(Router);
    expect(registry.get('export.run')!.enabled!()).toBe(false);
    Object.defineProperty(router, 'url', { get: () => '/export' });
    store.format.set('txt');
    expect(registry.get('export.run')!.enabled!()).toBe(true);
    await registry.run('export.run');
    await waitFor(() => !store.busy());
    expect(desk.saved.at(-1)?.format).toBe('txt');
    expect(h.api).toBeTruthy();
  });
});
