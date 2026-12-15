import {
  APP_OPERATION_NAMES,
  AppService,
  PROJECT_OPERATION_NAMES,
  ProjectService,
  WyonError,
  createMemoryStore,
  type MemoryStore,
  type OpenedProject,
  type ProjectDeps,
  type WyonApi,
} from '@wyon/core';
import { bundledLanguages } from './mock-languages';

export interface MockApiOptions {
  readonly now?: () => Date;
  /** Fills the demo project with a few sheets and a note. Default true. */
  readonly seed?: boolean;
}

export const DEMO_FOLDER = '/demo';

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
  let current: { folder: string; service: ProjectService } | null = null;
  const deps: ProjectDeps = {
    now,
    keepVersions: async () => (await app.getSettings()).versionsKept,
    starterProfile: (language) => app.starterProfile(language),
  };

  async function enter(folder: string, store: MemoryStore): Promise<OpenedProject> {
    const { service, meta, report } = await ProjectService.open(store, deps);
    current = { folder, service };
    await app.rememberProject(folder, meta.title);
    return { ...report, folder, meta };
  }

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

  const api = {
    ...appOps,
    ...projectOps,
    async openProject() {
      let store = stores.get(DEMO_FOLDER);
      if (!store) {
        store = createMemoryStore();
        stores.set(DEMO_FOLDER, store);
        const service = await ProjectService.create(store, { title: 'Demo project', language: 'fr' }, deps);
        if (options.seed !== false) {
          await seedDemo(service);
        }
      }
      return enter(DEMO_FOLDER, store);
    },
    async createProject(input: { title: string; language?: string }) {
      const store = createMemoryStore();
      let folder = `/projects/${slug(input.title)}`;
      for (let n = 2; stores.has(folder); n++) {
        folder = `/projects/${slug(input.title)}-${n}`;
      }
      await ProjectService.create(store, input, deps);
      stores.set(folder, store);
      return enter(folder, store);
    },
    async openRecentProject(folder: string) {
      const recent = await app.listRecentProjects();
      const store = stores.get(folder);
      return store && recent.some((r) => r.folder === folder) ? enter(folder, store) : null;
    },
    async closeProject() {
      current = null;
    },
    async exportProject() {
      return null;
    },
    async importWord() {
      return null;
    },
  };
  return api as unknown as WyonApi;
}
