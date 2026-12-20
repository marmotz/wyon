import { Service, computed, effect, inject, signal, untracked } from '@angular/core';
import {
  EXPORT_FORMATS,
  type ExportFormat,
  type ExportRequest,
  type ExportResult,
  type ExportSnapshotSummary,
  type FootnotePlacement,
  type PlanView,
  type ProjectSettings,
} from '@wyon/core';
import { WYON_API } from '../core/api/wyon-api';
import { ProjectState } from '../core/project/project-state';
import { Notifier } from '../core/util/notifier';
import { allTextIds, selectionIds, setChecked } from './export-selection';

export { EXPORT_FORMATS };

/** Page sizes and margins offered for a PDF (CSS `@page` values). */
export const PAGE_SIZES: readonly string[] = ['A4', 'A5', 'Letter'];
export const PAGE_MARGINS: readonly string[] = ['2cm', '2.5cm', '3cm', '1in'];

/**
 * What the author asked for in the Export screen: format, which texts, where the notes go, who the Word file is for
 * (D36) and the PDF page. Shared with the commands, so the keyboard does exactly what the buttons do.
 */
@Service()
export class ExportStore {
  private readonly api = inject(WYON_API);
  private readonly notifier = inject(Notifier);
  private readonly project = inject(ProjectState);

  readonly format = signal<ExportFormat>('docx');
  /** Empty: the project's own setting. */
  readonly notes = signal<FootnotePlacement | ''>('');
  readonly pageSize = signal('');
  readonly pageMargin = signal('');
  readonly targets = signal<readonly string[]>([]);
  readonly plan = signal<PlanView | null>(null);
  /** Checked text ids. */
  readonly checked = signal<ReadonlySet<string>>(new Set());
  readonly settings = signal<ProjectSettings | null>(null);
  /** People the author already knows from the feedback rounds, offered as recipients. */
  readonly knownPeople = signal<readonly string[]>([]);
  /** The Word exports kept to find untracked edits on import. */
  readonly snapshots = signal<readonly ExportSnapshotSummary[]>([]);
  readonly busy = signal(false);
  readonly result = signal<ExportResult | null>(null);
  readonly cancelled = signal(false);

  private known = new Set<string>();

  /** Ids to send, undefined for the whole work. */
  readonly ids = computed(() => selectionIds(this.plan()?.items ?? [], this.checked()));
  readonly textCount = computed(() => allTextIds(this.plan()?.items ?? []).length);
  readonly checkedCount = computed(() => this.checked().size);
  readonly canExport = computed(() => !this.busy() && this.checkedCount() > 0);

  readonly request = computed<ExportRequest>(() => {
    const format = this.format();
    const ids = this.ids();
    return {
      format,
      ...(ids === undefined ? {} : { selection: ids }),
      ...(this.notes() === '' ? {} : { notes: this.notes() as FootnotePlacement }),
      ...(format === 'docx' && this.targets().length > 0 ? { targets: this.targets() } : {}),
      ...(format === 'pdf' && this.pageSize() !== '' ? { pageSize: this.pageSize() } : {}),
      ...(format === 'pdf' && this.pageMargin() !== '' ? { pageMargin: this.pageMargin() } : {}),
    };
  });

  constructor() {
    effect(() => {
      this.project.revision();
      if (this.project.isOpen()) {
        untracked(() => void this.load());
      }
    });
  }

  async load(): Promise<void> {
    const [plan, settings, rounds, snapshots] = await Promise.all([
      this.notifier.attempt(() => this.api.getPlan()),
      this.notifier.attempt(() => this.api.getProjectSettings()),
      this.notifier.attempt(() => this.api.listFeedbackRounds()),
      this.notifier.attempt(() => this.api.listExportSnapshots()),
    ]);
    this.snapshots.set(snapshots ?? []);
    if (plan) {
      const ids = allTextIds(plan.items);
      // texts that appeared since are checked, texts the author unchecked stay unchecked
      const fresh = ids.filter((id) => !this.known.has(id));
      this.known = new Set(ids);
      this.checked.update((set) => new Set([...[...set].filter((id) => this.known.has(id)), ...fresh]));
      this.plan.set(plan);
    }
    if (settings) {
      this.settings.set(settings);
    }
    this.knownPeople.set([...new Set((rounds ?? []).flatMap((r) => r.authors.map((a) => a.person ?? a.name)))].sort());
  }

  async deleteSnapshot(exportId: string): Promise<boolean> {
    try {
      await this.api.deleteExportSnapshot(exportId);
    } catch (error) {
      this.notifier.error(error);
      return false;
    }
    await this.load();
    return true;
  }

  toggleNode(node: Parameters<typeof setChecked>[1], on: boolean): void {
    this.checked.update((set) => setChecked(set, node, on));
  }

  selectAll(on: boolean): void {
    this.checked.set(on ? new Set(allTextIds(this.plan()?.items ?? [])) : new Set());
  }

  toggleTarget(name: string): void {
    this.targets.update((list) => (list.includes(name) ? list.filter((n) => n !== name) : [...list, name]));
  }

  addTarget(name: string): void {
    const trimmed = name.trim();
    if (trimmed !== '' && !this.targets().includes(trimmed)) {
      this.targets.update((list) => [...list, trimmed]);
    }
  }

  /** Asks the shell where to save the file and writes it. Null (nothing written) when the author cancels. */
  async run(): Promise<ExportResult | null> {
    if (!this.canExport()) {
      return null;
    }
    this.busy.set(true);
    this.result.set(null);
    this.cancelled.set(false);
    let result: ExportResult | null = null;
    let failed = false;
    try {
      result = await this.api.exportProject(this.request());
    } catch (error) {
      failed = true;
      this.notifier.error(error);
    } finally {
      this.busy.set(false);
    }
    this.result.set(result);
    this.cancelled.set(!failed && result === null);
    if (result?.format === 'docx') {
      // a Word export keeps a snapshot: the Export screen lists it
      this.project.touch();
    }
    return result;
  }
}
