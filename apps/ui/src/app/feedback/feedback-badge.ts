import { Service, effect, inject, signal, untracked } from '@angular/core';
import { WYON_API } from '../core/api/wyon-api';
import { ProjectState } from '../core/project/project-state';

/** Passive counter of the feedback still open (D9): shown next to "Retours", never a reminder. */
@Service()
export class FeedbackBadge {
  private readonly api = inject(WYON_API);
  private readonly project = inject(ProjectState);

  readonly open = signal(0);

  constructor() {
    effect(() => {
      this.project.project();
      this.project.revision();
      untracked(() => void this.refresh());
    });
  }

  async refresh(): Promise<void> {
    if (!this.project.isOpen()) {
      this.open.set(0);
      return;
    }
    try {
      const rounds = await this.api.listFeedbackRounds();
      this.open.set(rounds.reduce((sum, r) => sum + r.open, 0));
    } catch {
      this.open.set(0);
    }
  }
}
