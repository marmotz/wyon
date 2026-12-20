import { Service, inject } from '@angular/core';
import { ProjectState } from '../../core/project/project-state';

const KEY_PREFIX = 'wyon.expanded-cards:';

/** Remembers, per project, which sheets have their panel card unfolded. A card is folded by default. */
@Service()
export class ExpandedCards {
  private readonly project = inject(ProjectState);

  has(id: string): boolean {
    return this.read().has(id);
  }

  set(ids: readonly string[], expanded: boolean): void {
    const key = this.key();
    if (!key) return;
    const next = this.read();
    for (const id of ids) {
      if (expanded) next.add(id);
      else next.delete(id);
    }
    try {
      globalThis.localStorage?.setItem(key, JSON.stringify([...next]));
    } catch {
      // Storage full or unavailable: the state is simply not remembered.
    }
  }

  private read(): Set<string> {
    const key = this.key();
    if (!key) return new Set();
    try {
      const parsed: unknown = JSON.parse(globalThis.localStorage?.getItem(key) ?? '[]');
      return new Set(Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : []);
    } catch {
      return new Set();
    }
  }

  private key(): string | null {
    const folder = this.project.project()?.folder;
    return folder ? KEY_PREFIX + folder : null;
  }
}
