import { Service, computed, inject, signal } from '@angular/core';
import { ProjectState } from '../core/project/project-state';

const KEY_PREFIX = 'wyon.collapsed-types:';

function read(key: string | null): ReadonlySet<string> {
  if (!key) return new Set();
  try {
    const parsed: unknown = JSON.parse(globalThis.localStorage?.getItem(key) ?? '[]');
    return Array.isArray(parsed) ? new Set(parsed.filter((t): t is string => typeof t === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

/** Remembers, per project, which sheet types are collapsed in the bible list. Everything is expanded by default. */
@Service()
export class CollapsedTypes {
  private readonly project = inject(ProjectState);
  /** Latest in-memory state, tagged with the storage key it belongs to (null = no project open). */
  private readonly local = signal<{ key: string | null; types: ReadonlySet<string> } | null>(null);

  readonly collapsed = computed<ReadonlySet<string>>(() => {
    const key = this.key();
    const local = this.local();
    return local && local.key === key ? local.types : read(key);
  });

  toggle(type: string): void {
    const next = new Set(this.collapsed());
    if (!next.delete(type)) next.add(type);
    this.commit(next);
  }

  setAll(types: readonly string[], collapsed: boolean): void {
    const next = new Set(this.collapsed());
    for (const type of types) {
      if (collapsed) next.add(type);
      else next.delete(type);
    }
    this.commit(next);
  }

  private commit(types: ReadonlySet<string>): void {
    const key = this.key();
    if (key) globalThis.localStorage?.setItem(key, JSON.stringify([...types]));
    this.local.set({ key, types });
  }

  private key(): string | null {
    const folder = this.project.project()?.folder;
    return folder ? KEY_PREFIX + folder : null;
  }
}
