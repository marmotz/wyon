import { Service, inject } from '@angular/core';
import { ProjectState } from '../core/project/project-state';

const KEY_PREFIX = 'wyon.sheet-filters:';

export interface FilterState {
  types: string[];
  statuses: string[];
  tags: string[];
  query: string;
}

function emptyState(): FilterState {
  return { types: [], statuses: [], tags: [], query: '' };
}

/** Remembers, per project, the filters of the bible sidebar so they survive a reload. */
@Service()
export class SheetFilters {
  private readonly project = inject(ProjectState);

  load(): FilterState {
    const key = this.key();
    const raw = key ? globalThis.localStorage?.getItem(key) : null;
    if (!raw) return emptyState();
    try {
      return sanitize(JSON.parse(raw));
    } catch {
      return emptyState();
    }
  }

  save(state: FilterState): void {
    const key = this.key();
    if (key) globalThis.localStorage?.setItem(key, JSON.stringify(state));
  }

  clear(): void {
    const key = this.key();
    if (key) globalThis.localStorage?.removeItem(key);
  }

  private key(): string | null {
    const folder = this.project.project()?.folder;
    return folder ? KEY_PREFIX + folder : null;
  }
}

function sanitize(value: unknown): FilterState {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return emptyState();
  const { types, statuses, tags, query } = value as Record<string, unknown>;
  return {
    types: strings(types),
    statuses: strings(statuses),
    tags: strings(tags),
    query: typeof query === 'string' ? query : '',
  };
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
}
