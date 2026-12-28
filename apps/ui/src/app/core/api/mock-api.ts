import {
  APP_OPERATION_NAMES,
  AppService,
  PROJECT_OPERATION_NAMES,
  ProjectService,
  WyonError,
  createMemoryStore,
  type MemoryStore,
  type ContextMenuRequest,
  type DictionaryScope,
  type OpenedProject,
  type OpenOutcome,
  type ExchangeEngine,
  type ExportArtifact,
  type ExportRequest,
  type ExportResult,
  type FeedbackRoundSummary,
  type MigrateOptions,
  type ProjectDeps,
  type WyonApi,
  legacyStatuses,
} from '@wyon/core';
import { bundledLanguages } from './mock-languages';

/** A Word file chosen by the author. */
export interface PickedFile {
  readonly buffer: Uint8Array;
  readonly fileName: string;
}

export interface MockApiOptions {
  readonly now?: () => Date;
  /**
   * Format writers and Word reader. Default: `@wyon/exchange`, loaded on first use so the main bundle stays small.
   * Pass a fake in tests that do not need real files.
   */
  readonly exchange?: ExchangeEngine;
  /** Where an export goes (the shell's save dialog). Null cancels. Default: a browser download. */
  readonly saveFile?: (artifact: ExportArtifact) => Promise<string | null>;
  /** The Word file to import (the shell's open dialog). Null cancels. Default: a browser file chooser. */
  readonly pickWordFile?: () => Promise<PickedFile | null>;
  /** Fills the demo project with a few sheets and a note. Default true. */
  readonly seed?: boolean;
  /** Replaces the format migrations and target format of the projects it opens. Tests only. */
  readonly migrate?: MigrateOptions;
}

export const DEMO_FOLDER = '/demo';

const byteLength = (content: string | Uint8Array): number => (typeof content === 'string' ? new TextEncoder().encode(content).length : content.length);

/** Browser fallback of the save dialog: downloads the file. A PDF stays a printable HTML page here. */
async function downloadFile(artifact: ExportArtifact): Promise<string | null> {
  if (typeof document === 'undefined') {
    return `/exports/${artifact.fileName}`;
  }
  const name = artifact.renderPdf ? artifact.fileName.replace(/\.pdf$/, '.html') : artifact.fileName;
  const part = (typeof artifact.content === 'string' ? artifact.content : new Uint8Array(artifact.content)) as BlobPart;
  const url = URL.createObjectURL(new Blob([part], { type: artifact.renderPdf ? 'text/html' : artifact.mime }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
  return name;
}

/** Browser fallback of the open dialog: a file chooser for a .docx file. */
function chooseWordFile(): Promise<PickedFile | null> {
  if (typeof document === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.docx';
    input.addEventListener('change', async () => {
      const file = input.files?.[0];
      resolve(file ? { buffer: new Uint8Array(await file.arrayBuffer()), fileName: file.name } : null);
    });
    input.addEventListener('cancel', () => resolve(null));
    input.click();
  });
}

const slug = (title: string): string =>
  title
    .normalize('NFD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-') || 'project';

async function seedDemo(service: ProjectService): Promise<void> {
  const alice = await service.createSheet({ type: 'character', title: 'Alice Martin', fields: { role: 'Protagonist' } });
  const bob = await service.createSheet({ type: 'character', title: 'Robert Machin', fields: { role: 'Antagonist' } });
  const town = await service.createSheet({ type: 'place', title: 'Brindemer', fields: { placeType: 'Village' } });
  await service.createSheet({ type: 'idea', title: 'A storm that never ends' });
  await service.linkSheets(alice.id, bob.id, { fromA: 'rival of', fromB: 'rival of' });
  await service.linkSheets(alice.id, town.id, { fromA: 'lives in' });
  await service.createText({ title: 'Chapter 1', body: 'The rain had not stopped for three days.' });
}

/** A capture made while the app is running: written after the project opens, as opening turns any note left in the inbox into an idea sheet. */
async function seedDemoNote(service: ProjectService): Promise<void> {
  await service.captureNote('A lighthouse keeper who never sleeps\nHe sees ships that do not exist.');
}

/**
 * In-memory {@link WyonApi}: the same `AppService` and `ProjectService` the shell uses, over memory stores.
 * "Open project" opens the demo project; created projects stay available for the recent list.
 */
export function createMockApi(options: MockApiOptions = {}): WyonApi {
  const now = options.now ?? (() => new Date());
  const app = new AppService({ config: createMemoryStore(), languages: bundledLanguages, now });
  const stores = new Map<string, MemoryStore>();
  let current: { folder: string; service: ProjectService; opened: OpenedProject } | null = null;
  let engine: ExchangeEngine | undefined = options.exchange;
  const loadEngine = async (): Promise<void> => {
    engine ??= (await import('@wyon/exchange')) as ExchangeEngine;
  };
  // The writers are synchronous for some formats: operations load the library first, then call through this.
  const lazyEngine: ExchangeEngine = {
    exportDocx: (...a) => engine!.exportDocx(...a),
    importDocx: (...a) => engine!.importDocx(...a),
    readDocxExportId: (...a) => engine!.readDocxExportId(...a),
    exportMarkdown: (...a) => engine!.exportMarkdown(...a),
    exportPlainText: (...a) => engine!.exportPlainText(...a),
    exportEpub: (...a) => engine!.exportEpub(...a),
    exportPdfHtml: (...a) => engine!.exportPdfHtml(...a),
  };
  const deps: ProjectDeps = {
    now,
    exchange: lazyEngine,
    keepVersions: async () => (await app.getSettings()).versionsKept,
    starterProfile: (language) => app.starterProfile(language),
    migrationData: async () => ({ statuses: legacyStatuses(await app.getSettings()) }),
    ...(options.migrate ? { migrate: options.migrate } : {}),
  };

  async function opened(folder: string, store: MemoryStore): Promise<OpenOutcome> {
    return { kind: 'opened', project: await enter(folder, store) };
  }

  async function enter(folder: string, store: MemoryStore): Promise<OpenedProject> {
    const { service, meta, report, migrated, adopted } = await ProjectService.open(store, deps);
    const project = { ...report, folder, meta, ...(migrated === undefined ? {} : { migrated }), ...(adopted === undefined ? {} : { adopted }) };
    const { migrated: _migrated, adopted: _adopted, ...quiet } = project;
    current = { folder, service, opened: quiet }; // a reload does not announce the opening again
    await app.rememberProject(folder, meta.title);
    return project;
  }

  const need = (): ProjectService => {
    if (!current) {
      throw new WyonError('not-a-project', 'no project is open');
    }
    return current.service;
  };

  const projectOps: Record<string, unknown> = {};
  for (const name of PROJECT_OPERATION_NAMES) {
    projectOps[name] = (...args: unknown[]) => {
      if (!current) {
        return Promise.reject(new WyonError('not-a-project', 'no project is open'));
      }
      const service = current.service as unknown as Record<string, (...a: unknown[]) => Promise<unknown>>;
      return service[name]!.apply(current.service, args);
    };
  }
  const appOps: Record<string, unknown> = {};
  for (const name of APP_OPERATION_NAMES) {
    const target = app as unknown as Record<string, (...a: unknown[]) => Promise<unknown>>;
    appOps[name] = (...args: unknown[]) => target[name]!.apply(app, args);
  }

  // Stands in for the shell, which sees every right click the page did not take. There is no spell checker here.
  const contextListeners = new Set<(request: ContextMenuRequest) => void>();
  const onRightClick = (event: MouseEvent): void => {
    if (event.defaultPrevented) return;
    event.preventDefault();
    const request = { x: event.clientX, y: event.clientY, word: '', suggestions: [] };
    queueMicrotask(() => contextListeners.forEach((listener) => listener(request)));
  };
  const onContextMenu = (listener: (request: ContextMenuRequest) => void): (() => void) => {
    contextListeners.add(listener);
    document.addEventListener('contextmenu', onRightClick);
    return () => {
      contextListeners.delete(listener);
      if (contextListeners.size === 0) document.removeEventListener('contextmenu', onRightClick);
    };
  };

  const api = {
    ...appOps,
    ...projectOps,
    async openProject(): Promise<OpenOutcome> {
      let store = stores.get(DEMO_FOLDER);
      let fresh = false;
      if (!store) {
        fresh = true;
        store = createMemoryStore();
        stores.set(DEMO_FOLDER, store);
        const service = await ProjectService.create(store, { title: 'Demo project', language: 'fr' }, deps);
        if (options.seed !== false) {
          await seedDemo(service);
        }
      }
      const result = await opened(DEMO_FOLDER, store);
      if (fresh && options.seed !== false) {
        await seedDemoNote(current!.service);
      }
      return result;
    },
    async createProject(input: { title: string; language?: string }) {
      const store = createMemoryStore();
      let folder = `/projects/${slug(input.title)}`;
      for (let n = 2; stores.has(folder); n++) {
        folder = `/projects/${slug(input.title)}-${n}`;
      }
      await ProjectService.create(store, input, deps);
      stores.set(folder, store);
      return opened(folder, store);
    },
    async openExistingProject() {
      return null; // the mock never creates in a folder already used
    },
    async openRecentProject(folder: string) {
      const recent = await app.listRecentProjects();
      const store = stores.get(folder);
      return store && recent.some((r) => r.folder === folder) ? opened(folder, store) : null;
    },
    async resolvePendingOpen() {
      return null;
    },
    async getOpenedProject() {
      return current?.opened ?? null;
    },
    async closeProject() {
      current = null;
    },
    async exportProject(request: ExportRequest): Promise<ExportResult | null> {
      const service = need();
      await loadEngine();
      const artifact = await service.buildExport(request);
      const path = await (options.saveFile ?? downloadFile)(artifact);
      return path === null ? null : { format: artifact.format, path, bytes: byteLength(artifact.content), texts: artifact.texts };
    },
    async importWord(): Promise<FeedbackRoundSummary | null> {
      const service = need();
      const file = await (options.pickWordFile ?? chooseWordFile)();
      if (file === null) {
        return null;
      }
      await loadEngine();
      return service.importWordFeedback(file.buffer, file.fileName);
    },
    onContextMenu,
    async replaceMisspelling() {
      // nothing is ever flagged here
    },
    async addWord(word: string, scope: DictionaryScope) {
      await (scope === 'project' ? need() : app).addDictionaryWord(word);
    },
  };
  return api as unknown as WyonApi;
}
