import { Service, computed, effect, inject, signal, untracked } from '@angular/core';
import type { CreateSheetInput, LinkLabels, Sheet, SheetAvatarInput, SheetPatch, SheetSummary, TextSummary } from '@wyon/core';
import { WYON_API } from '../core/api/wyon-api';
import { ProjectState } from '../core/project/project-state';
import { Notifier } from '../core/util/notifier';

/** A link between two sheets, with the label each side wrote (its own point of view). */
export interface SheetLinkView {
  readonly key: string;
  readonly a: string;
  readonly b: string;
  /** Label written in sheet `a` about `b`. */
  readonly labelA?: string;
  /** Label written in sheet `b` about `a`. */
  readonly labelB?: string;
}

export const linkKey = (x: string, y: string): string => (x < y ? `${x}|${y}` : `${y}|${x}`);

/** Shared state of the bible: the sheet list, the loaded sheets and the links between them. */
@Service()
export class BibleStore {
  private readonly api = inject(WYON_API);
  private readonly project = inject(ProjectState);
  private readonly notifier = inject(Notifier);

  private folder: string | null = this.project.project()?.folder ?? null;

  readonly sheets = signal<readonly SheetSummary[]>([]);
  readonly texts = signal<readonly TextSummary[]>([]);
  readonly details = signal<Readonly<Record<string, Sheet>>>({});
  readonly loaded = signal(false);
  /** `blob:` URLs of the avatar images, by sheet id. Filled on demand by {@link ensureAvatar}. */
  readonly avatarUrls = signal<Readonly<Record<string, string>>>({});
  /** Sheets whose image is being read; the token tells a stale read from the current one. */
  private readonly avatarReads = new Map<string, symbol>();

  readonly byId = computed(() => new Map(this.sheets().map((s) => [s.id, s])));

  /** Links of the sheets whose details are loaded, each pair once. */
  readonly links = computed<readonly SheetLinkView[]>(() => {
    const pairs = new Map<string, SheetLinkView>();
    for (const sheet of Object.values(this.details())) {
      for (const link of sheet.links) {
        const key = linkKey(sheet.id, link.to);
        const first = sheet.id < link.to;
        const [a, b] = first ? [sheet.id, link.to] : [link.to, sheet.id];
        const current = pairs.get(key) ?? { key, a, b };
        pairs.set(key, {
          ...current,
          ...(link.label === undefined ? {} : first ? { labelA: link.label } : { labelB: link.label }),
        });
      }
    }
    return [...pairs.values()];
  });

  constructor() {
    // A different project (or none): nothing of the previous one may stay.
    effect(() => {
      const folder = this.project.project()?.folder ?? null;
      untracked(() => {
        if (folder === this.folder) {
          return;
        }
        this.folder = folder;
        this.sheets.set([]);
        this.texts.set([]);
        this.details.set({});
        this.loaded.set(false);
        this.revokeAvatars();
      });
    });
  }

  /** Reloads the list (and forgets cached sheets). `withDetails` also loads every sheet, for the link map. */
  async load(withDetails = false): Promise<void> {
    const [sheets, texts] = await Promise.all([
      this.notifier.attempt(() => this.api.listSheets()),
      this.notifier.attempt(() => this.api.listTexts()),
    ]);
    this.sheets.set(sheets ?? []);
    this.texts.set(texts ?? []);
    this.details.set({});
    this.loaded.set(true);
    if (withDetails) {
      await this.loadAllDetails();
    }
  }

  /** Loads the sheets that are not cached yet. Cached sheets keep their identity, so watchers do not see a change. */
  async loadAllDetails(): Promise<void> {
    const missing = this.sheets().filter((s) => this.details()[s.id] === undefined);
    if (missing.length === 0) {
      return;
    }
    const loaded = await Promise.all(missing.map((s) => this.notifier.attempt(() => this.api.getSheet(s.id))));
    const fresh = loaded.filter((s): s is Sheet => s !== undefined);
    this.details.update((d) => ({ ...Object.fromEntries(fresh.map((s) => [s.id, s])), ...d }));
  }

  /** A sheet by id, from the cache or the project. Undefined when it cannot be read. */
  async detail(id: string): Promise<Sheet | undefined> {
    const cached = this.details()[id];
    if (cached) {
      return cached;
    }
    const sheet = await this.notifier.attempt(() => this.api.getSheet(id));
    if (sheet) {
      this.details.update((d) => ({ ...d, [id]: sheet }));
    }
    return sheet;
  }

  async create(input: CreateSheetInput): Promise<Sheet | undefined> {
    const sheet = await this.notifier.attempt(() => this.api.createSheet(input));
    if (sheet) {
      await this.refreshList();
      this.details.update((d) => ({ ...d, [sheet.id]: sheet }));
    }
    return sheet;
  }

  async update(id: string, patch: SheetPatch): Promise<Sheet | undefined> {
    const sheet = await this.notifier.attempt(() => this.api.updateSheet(id, patch));
    if (sheet) {
      this.details.update((d) => ({ ...d, [id]: sheet }));
      await this.refreshList();
    }
    return sheet;
  }

  async remove(id: string): Promise<boolean> {
    const done = await this.notifier.attempt(async () => {
      await this.api.deleteSheet(id);
      return true;
    });
    if (done) {
      this.revokeAvatars([id]);
      // Every reference to the sheet was removed from the other files: reload what we know.
      const loadedAll = Object.keys(this.details()).length > 1;
      await this.load(loadedAll);
      this.project.touch();
    }
    return done ?? false;
  }

  /** Sets, replaces or removes (`null`) the avatar of a sheet. Applied at once, outside any draft. */
  async setAvatar(id: string, avatar: SheetAvatarInput | null): Promise<Sheet | undefined> {
    const sheet = await this.notifier.attempt(() => this.api.setSheetAvatar(id, avatar));
    if (sheet) {
      this.revokeAvatars([id]);
      this.details.update((d) => ({ ...d, [id]: sheet }));
      await this.refreshList();
    }
    return sheet;
  }

  /** Reads the image of a sheet's avatar once and keeps its `blob:` URL in {@link avatarUrls}. */
  async ensureAvatar(id: string): Promise<void> {
    if (this.avatarUrls()[id] !== undefined || this.avatarReads.has(id)) {
      return;
    }
    const token = Symbol(id);
    this.avatarReads.set(id, token);
    const bytes = await this.notifier.attempt(() => this.api.getSheetAvatarImage(id));
    if (this.avatarReads.get(id) !== token) {
      return; // replaced, deleted or the project closed while reading
    }
    this.avatarReads.delete(id);
    if (bytes) {
      const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'image/png' }));
      this.avatarUrls.update((urls) => ({ ...urls, [id]: url }));
    }
  }

  /** Revokes the cached image URLs of the given sheets, or of every sheet. */
  private revokeAvatars(ids?: readonly string[]): void {
    const urls = this.avatarUrls();
    const targets = ids ?? [...new Set([...Object.keys(urls), ...this.avatarReads.keys()])];
    const kept = { ...urls };
    for (const id of targets) {
      this.avatarReads.delete(id);
      const url = kept[id];
      if (url !== undefined) {
        URL.revokeObjectURL(url);
        delete kept[id];
      }
    }
    this.avatarUrls.set(kept);
  }

  async link(a: string, b: string, labels?: LinkLabels): Promise<boolean> {
    const done = await this.notifier.attempt(async () => {
      await this.api.linkSheets(a, b, labels);
      return true;
    });
    if (done) {
      await this.refreshDetails([a, b]);
    }
    return done ?? false;
  }

  async unlink(a: string, b: string): Promise<boolean> {
    const done = await this.notifier.attempt(async () => {
      await this.api.unlinkSheets(a, b);
      return true;
    });
    if (done) {
      await this.refreshDetails([a, b]);
    }
    return done ?? false;
  }

  /** Re-reads sheets after an operation that changed them on the other side too. */
  private async refreshDetails(ids: readonly string[]): Promise<void> {
    const sheets = await Promise.all(ids.map((id) => this.notifier.attempt(() => this.api.getSheet(id))));
    this.details.update((d) => ({ ...d, ...Object.fromEntries(sheets.filter((s): s is Sheet => s !== undefined).map((s) => [s.id, s])) }));
  }

  private async refreshList(): Promise<void> {
    const sheets = await this.notifier.attempt(() => this.api.listSheets());
    if (sheets) {
      this.sheets.set(sheets);
    }
  }
}
