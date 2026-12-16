import { Service, inject } from '@angular/core';
import { ProjectState } from '../core/project/project-state';

const KEY_PREFIX = 'wyon.last-sheet:';

/** Remembers, per project, the sheet the author had open last, so the bible can reopen it. */
@Service()
export class LastSheet {
  private readonly project = inject(ProjectState);

  get(): string | null {
    const key = this.key();
    return key ? (globalThis.localStorage?.getItem(key) ?? null) : null;
  }

  set(id: string): void {
    const key = this.key();
    if (key) globalThis.localStorage?.setItem(key, id);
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
