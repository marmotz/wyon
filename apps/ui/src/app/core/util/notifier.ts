import { Service, signal } from '@angular/core';
import { WyonError } from '@wyon/core';

export interface Notice {
  readonly id: number;
  readonly kind: 'info' | 'error';
  /** Interface key, translated by the shell. */
  readonly key: string;
  readonly params?: Readonly<Record<string, string | number>>;
  /** Raw detail (error message from the core), shown as is. */
  readonly detail?: string;
}

/** Passive messages (D9): they never block, and the author can dismiss them. */
@Service()
export class Notifier {
  readonly notices = signal<readonly Notice[]>([]);
  private nextId = 1;

  info(key: string, params?: Readonly<Record<string, string | number>>): void {
    this.push({ kind: 'info', key, ...(params ? { params } : {}) });
  }

  error(error: unknown): void {
    const code = error instanceof WyonError ? error.code : 'unknown';
    const detail = error instanceof Error ? error.message : String(error);
    this.push({ kind: 'error', key: `error.${code}`, detail });
  }

  dismiss(id: number): void {
    this.notices.update((list) => list.filter((n) => n.id !== id));
  }

  clear(): void {
    this.notices.set([]);
  }

  /** Runs `work`; a failure becomes a notice and `undefined` is returned. */
  async attempt<T>(work: () => Promise<T>): Promise<T | undefined> {
    try {
      return await work();
    } catch (error) {
      this.error(error);
      return undefined;
    }
  }

  private push(notice: Omit<Notice, 'id'>): void {
    this.notices.update((list) => [...list.slice(-4), { ...notice, id: this.nextId++ }]);
  }
}
