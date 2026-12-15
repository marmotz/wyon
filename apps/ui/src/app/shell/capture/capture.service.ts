import { Service, inject, signal } from '@angular/core';
import { WYON_API } from '../../core/api/wyon-api';
import { ProjectState } from '../../core/project/project-state';
import { debounced } from '../../core/util/debounce';
import { Notifier } from '../../core/util/notifier';

export const CAPTURE_SAVE_DELAY_MS = 400;

/**
 * Quick capture (D5, D91): a blank page above any screen. Nothing is created until the author types, and
 * every keystroke is saved (debounced), so nothing can be lost. The note lands in the inbox.
 */
@Service()
export class CaptureService {
  private readonly api = inject(WYON_API);
  private readonly project = inject(ProjectState);
  private readonly notifier = inject(Notifier);

  readonly isOpen = signal(false);
  readonly body = signal('');
  /** Id of the note being written, once something has been typed. */
  readonly noteId = signal<string | null>(null);
  readonly saving = signal(false);
  /** Number of notes captured since the app started, for the "saved" hint. */
  readonly savedCount = signal(0);

  private chain: Promise<void> = Promise.resolve();
  private readonly save = debounced(() => this.persist(), CAPTURE_SAVE_DELAY_MS);

  /** Opens a fresh page. Needs an open project. */
  open(): boolean {
    if (!this.project.isOpen()) {
      this.notifier.info('capture.needs-project');
      return false;
    }
    this.body.set('');
    this.noteId.set(null);
    this.isOpen.set(true);
    return true;
  }

  edit(body: string): void {
    this.body.set(body);
    this.save.call();
  }

  /** Writes what is pending, then hides the overlay. */
  async close(): Promise<void> {
    this.isOpen.set(false);
    await this.flush();
  }

  /** Resolves when everything typed so far is stored. */
  flush(): Promise<void> {
    this.save.flush();
    return this.chain;
  }

  private persist(): void {
    const body = this.body();
    this.saving.set(true);
    this.chain = this.chain.then(async () => {
      try {
        const id = this.noteId();
        if (id === null) {
          if (body.trim() === '') {
            return;
          }
          const note = await this.api.captureNote(body);
          this.noteId.set(note.id);
          this.savedCount.update((n) => n + 1);
        } else {
          await this.api.updateNote(id, body);
        }
        await this.project.refreshInboxCount();
        this.project.touch();
      } catch (error) {
        this.notifier.error(error);
      } finally {
        this.saving.set(false);
      }
    });
  }
}
