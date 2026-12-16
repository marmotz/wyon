import { Service, inject } from '@angular/core';
import { ProjectState } from '../core/project/project-state';

const KEY_PREFIX = 'wyon.sheet-filters:';

export interface FilterState {
  types: string[];
  status: string;
  tag: string;
  query: string;
}

function emptyState(): FilterState {
  return { types: [], status: '', tag: '', query: '' };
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
  const { types, status, tag, query } = value as Record<string, unknown>;
  return {
    types: Array.isArray(types) ? types.filter((t): t is string => typeof t === 'string') : [],
    status: typeof status === 'string' ? status : '',
    tag: typeof tag === 'string' ? tag : '',
    query: typeof query === 'string' ? query : '',
  };
}
