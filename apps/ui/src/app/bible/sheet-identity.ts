import { Component, computed, inject, input } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import type { SheetSummary } from '@wyon/core';
import { StatusStore } from '../core/project/status-store';
import { SheetAvatar } from './sheet-avatar';

/** Display-only identity of a sheet: avatar, name, and a second line (status, else tags, else type). No link, no button. */
@Component({
  selector: 'wyon-sheet-identity',
  imports: [SheetAvatar, TranslocoPipe],
  styles: `
    :host { display: flex; align-items: center; gap: 0.7rem; min-width: 0; }
    wyon-sheet-avatar { display: flex; flex: none; }
    .avatar { display: grid; place-items: center; width: 2.1rem; height: 2.1rem; flex: none; border-radius: 50%; background: var(--accent-soft); color: var(--accent); font-weight: 700; object-fit: cover; }
    .row-text { display: flex; flex-direction: column; min-width: 0; }
    .row-text > .muted { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  `,
  template: `
    <wyon-sheet-avatar [sheet]="sheet()" />
    <span class="row-text">
      <span class="name" data-testid="identity-name">{{ sheet().title || ('sheet.untitled' | transloco) }}</span>
      @if (sheet().status) {
        <span class="chip status small" [attr.data-color]="statusStore.color(sheet().status!)" data-testid="row-status">{{ subtitle() }}</span>
      } @else {
        <span class="muted small" data-testid="identity-subtitle">{{ subtitle() }}</span>
      }
    </span>
  `,
})
export class SheetIdentity {
  readonly sheet = input.required<SheetSummary>();

  protected readonly statusStore = inject(StatusStore);
  private readonly transloco = inject(TranslocoService);

  /** Second line: the status, else the tags, else the type. */
  protected readonly subtitle = computed(() => {
    const sheet = this.sheet();
    const status = this.statusStore.options().find((s) => s.id === sheet.status)?.label ?? sheet.status;
    if (status) {
      return status;
    }
    return sheet.tags.length > 0 ? sheet.tags.map((t) => `#${t}`).join(' ') : this.transloco.translate(`sheet.type.${sheet.type}`);
  });
}
