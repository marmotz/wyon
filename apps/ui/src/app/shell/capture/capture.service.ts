import { Service, inject, signal } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import type { SheetType } from '@wyon/core';
import { BibleStore } from '../../bible/bible-store';
import { WYON_API } from '../../core/api/wyon-api';
import { ProjectState } from '../../core/project/project-state';
import { UiPrefs, type CaptureKind } from '../../core/settings/ui-prefs';
import { debounced } from '../../core/util/debounce';
import { NOTICE_AUTO_DISMISS_MS, Notifier } from '../../core/util/notifier';

export const CAPTURE_SAVE_DELAY_MS = 400;

/**
 * Quick capture (D5, D91): a blank page above any screen. Nothing is created until the author types, and
 * every keystroke is saved (debounced) in a note, so nothing can be lost. Closing the page classifies the
 * note as a text (root of the plan) or as a sheet of the chosen type; the last choice is preselected.
 */
@Service()
export class CaptureService {
  private readonly api = inject(WYON_API);
  private readonly project = inject(ProjectState);
  private readonly notifier = inject(Notifier);
  private readonly prefs = inject(UiPrefs);
  private readonly bible = inject(BibleStore);
  private readonly transloco = inject(TranslocoService);

  readonly isOpen = signal(false);
  readonly body = signal('');
  /** Id of the note being written, once something has been typed. */
  readonly noteId = signal<string | null>(null);
  readonly saving = signal(false);
  /** Where the capture goes when the page is closed (last choice, kept per device). */
  readonly kind = signal<CaptureKind>(this.prefs.prefs().captureKind);
  readonly sheetType = signal<SheetType>(this.prefs.prefs().captureSheetType);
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

  setKind(kind: CaptureKind): void {
    this.kind.set(kind);
    this.prefs.set({ captureKind: kind });
  }

  setSheetType(type: SheetType): void {
    this.sheetType.set(type);
    this.prefs.set({ captureSheetType: type });
  }

  /** Writes what is pending, hides the overlay, then turns the note into a text or a sheet. A blank page creates nothing. */
  async close(): Promise<void> {
    // A second request (Escape, then a click on a backdrop not yet removed) must not classify the note twice.
    if (!this.isOpen()) {
      return;
    }
    this.isOpen.set(false);
    await this.flush();
    const id = this.noteId();
    if (id === null || this.body().trim() === '') {
      return;
    }
    const sheet = this.kind() === 'sheet';
    const type = this.sheetType();
    const result = await this.notifier.attempt(() => this.api.classifyNote(id, sheet ? { kind: 'sheet', type } : { kind: 'text' }));
    if (!result) {
      return;
    }
    this.noteId.set(null);
    this.project.touch();
    if (this.bible.loaded()) {
      await this.bible.load();
    }
    // The home counters come from the consistency report, which only a check refreshes.
    await this.project.recheck();
    const opts = { autoDismissMs: NOTICE_AUTO_DISMISS_MS };
    if (result.kind === 'sheet') {
      this.notifier.info('capture.classified.sheet', { type: this.transloco.translate(`sheet.type.${type}`) }, { ...opts, link: { labelKey: 'capture.open-sheet', url: `/bible/sheets/${result.id}` } });
    } else {
      this.notifier.info('capture.classified.text', undefined, { ...opts, link: { labelKey: 'capture.open-text', url: `/writing/${result.id}` } });
    }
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
            this.project.touch();
      } catch (error) {
        this.notifier.error(error);
      } finally {
        this.saving.set(false);
      }
    });
  }
}
