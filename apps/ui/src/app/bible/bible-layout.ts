import { Component, inject, input } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { SheetPanelService } from '../shell/panel/sheet-panel.service';
import { BibleStore } from './bible-store';
import { LastSheet } from './last-sheet';
import { SheetList } from './sheet-list';

/** Shown on the right of the bible while no sheet is open. */
@Component({
  selector: 'wyon-bible-empty',
  imports: [TranslocoPipe],
  template: `<p class="bible-pick muted" data-testid="bible-pick">{{ 'bible.pick' | transloco }}</p>`,
})
export class BibleEmpty {
  private readonly store = inject(BibleStore);
  private readonly lastSheet = inject(LastSheet);
  private readonly router = inject(Router);

  constructor() {
    void this.reopenLast();
  }

  /** Opening the bible reopens the last sheet, as long as it still exists. */
  private async reopenLast(): Promise<void> {
    const id = this.lastSheet.get();
    if (!id) return;
    if (!this.store.loaded()) {
      await this.store.load();
    }
    if (this.store.byId().has(id)) {
      await this.router.navigate(['/bible/sheets', id], { replaceUrl: true });
    } else {
      this.lastSheet.clear();
    }
  }
}

/** The bible space: the list of sheets on the left, the open sheet (or a hint) on the right. */
@Component({
  selector: 'wyon-bible-layout',
  imports: [SheetList, RouterOutlet],
  template: `
    <div class="bible-layout" data-testid="bible">
      <wyon-sheet-list class="bible-list" [new]="requestNew()" />
      <div class="bible-detail"><router-outlet /></div>
    </div>
  `,
})
export class BibleLayout {
  /** `?new=1` opens the creation form of the list (palette command). */
  readonly requestNew = input<string | undefined>(undefined, { alias: 'new' });

  constructor() {
    // The sheet panel is open by default in the bible; the author can still close it.
    inject(SheetPanelService).show();
  }
}
