import { Service, computed, effect, inject, signal, untracked } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { DEFAULT_PROJECT_STATUSES, type ProjectStatus } from '@wyon/core';
import { WYON_API } from '../api/wyon-api';
import { Notifier } from '../util/notifier';
import { ProjectState } from './project-state';

/** The progress statuses of the open project (id, optional name, colour), reloaded when a project opens or after an edit. */
@Service()
export class StatusStore {
  private readonly api = inject(WYON_API);
  private readonly notifier = inject(Notifier);
  private readonly project = inject(ProjectState);
  private readonly transloco = inject(TranslocoService);

  readonly statuses = signal<readonly ProjectStatus[]>([]);
  /** Statuses ready for a selector: the displayed label is the name, else the translation of the id. */
  readonly options = computed(() => this.statuses().map((s) => ({ id: s.id, label: this.labelOf(s) })));

  constructor() {
    effect(() => {
      this.project.revision();
      const open = this.project.isOpen();
      untracked(() => {
        if (open) {
          void this.refresh();
        } else {
          this.statuses.set([]);
        }
      });
    });
  }

  async refresh(): Promise<void> {
    const settings = await this.notifier.attempt(() => this.api.getProjectSettings());
    this.statuses.set(settings?.statuses ?? DEFAULT_PROJECT_STATUSES);
  }

  /** Takes the statuses returned by a project settings update, without another round trip. */
  apply(statuses: readonly ProjectStatus[]): void {
    this.statuses.set(statuses);
  }

  /** Label of a status id; an id the project no longer defines falls back to its translation, then to the id. */
  label(id: string): string {
    const known = this.statuses().find((s) => s.id === id);
    return known ? this.labelOf(known) : this.transloco.translate(`status.${id}`);
  }

  /** Colour id of a status; undefined for an id the project does not define (rendered neutral). */
  color(id: string | undefined): string | undefined {
    return id ? this.statuses().find((s) => s.id === id)?.color : undefined;
  }

  private labelOf(s: ProjectStatus): string {
    return s.name ?? this.transloco.translate(`status.${s.id}`);
  }
}
