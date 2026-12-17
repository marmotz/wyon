import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import type { Sheet } from '@wyon/core';
import { BibleStore } from '../../bible/bible-store';
import { filledFields } from '../../bible/field-format';
import { StatusStore } from '../../core/project/status-store';
import { SheetPanelService, type PanelEntry } from './sheet-panel.service';

/** One sheet of the panel: header with the author's controls, then what the sheet says. Links are followable. */
@Component({
  selector: 'wyon-sheet-card',
  imports: [RouterLink, TranslocoPipe],
  template: `
    <article class="sheet-card" [class.pinned]="entry().pinned" [attr.data-testid]="'panel-card-' + entry().id">
      <header class="row">
        <button
          type="button"
          class="btn ghost grow left"
          [attr.aria-expanded]="!entry().collapsed"
          (click)="panel.toggleCollapse(entry().id)"
          data-testid="card-collapse"
        >
          <strong>{{ sheet()?.title || ('sheet.untitled' | transloco) }}</strong>
          @if (sheet(); as s) {
            <span class="muted small">{{ 'sheet.type.' + s.type | transloco }}</span>
          }
          @if (entry().origin === 'auto') {
            <span class="chip small">{{ 'panel.auto' | transloco }}</span>
          }
        </button>
        <button type="button" class="btn ghost" [attr.aria-pressed]="entry().pinned" (click)="panel.togglePin(entry().id)" data-testid="card-pin">
          {{ (entry().pinned ? 'panel.unpin' : 'panel.pin') | transloco }}
        </button>
        <button type="button" class="btn ghost" [attr.aria-label]="'panel.move-up' | transloco" (click)="panel.move(entry().id, -1)" data-testid="card-up">&uarr;</button>
        <button type="button" class="btn ghost" [attr.aria-label]="'panel.move-down' | transloco" (click)="panel.move(entry().id, 1)" data-testid="card-down">&darr;</button>
        <button type="button" class="btn ghost" [attr.aria-label]="'panel.close' | transloco" (click)="panel.close(entry().id)" data-testid="card-close">&times;</button>
      </header>
      @if (!entry().collapsed) {
        @if (sheet(); as s) {
          <div class="sheet-card-body">
            @if (s.status || s.tags.length) {
              <p class="small chips">
                @if (s.status) {
                  <span class="chip status" [attr.data-color]="statusStore.color(s.status)" data-testid="card-status">{{ statusStore.label(s.status) }}</span>
                }
                @for (t of s.tags; track t) {
                  <span class="chip tag">{{ t }}</span>
                }
              </p>
            }
            <dl>
              @for (f of fields(); track f.def.name) {
                <dt class="muted small">{{ 'sheet.field.' + f.def.name | transloco }}</dt>
                <dd>{{ f.text }}</dd>
              }
              @if (s.links.length) {
                <dt class="muted small" data-testid="card-links-title">{{ 'sheet.links' | transloco }}</dt>
                <dd>
                  <ul class="plain links" data-testid="card-links">
                    @for (l of s.links; track l.to) {
                      <li>
                        <button type="button" class="btn link" (click)="panel.open(l.to)" data-testid="card-follow">
                          {{ titleOf(l.to) }}
                        </button>
                        @if (l.label) {
                          <span class="muted small">{{ l.label }}</span>
                        }
                      </li>
                    }
                  </ul>
                </dd>
              }
            </dl>
            @if (s.body) {
              <p class="excerpt">{{ s.body }}</p>
            }
            @if (s.appearances.length) {
              <p class="muted small">{{ 'sheet.appearances' | transloco }}: {{ appearanceTitles(s) }}</p>
            }
            <a class="small" [routerLink]="['/bible/sheets', s.id]">{{ 'panel.edit' | transloco }}</a>
          </div>
        } @else {
          <p class="muted small">{{ 'panel.loading' | transloco }}</p>
        }
      }
    </article>
  `,
})
export class SheetCard {
  readonly entry = input.required<PanelEntry>();
  protected readonly panel = inject(SheetPanelService);
  protected readonly statusStore = inject(StatusStore);
  private readonly bible = inject(BibleStore);
  protected readonly sheet = signal<Sheet | undefined>(undefined);
  protected readonly fields = computed(() => {
    const s = this.sheet();
    return s ? filledFields(s, (id) => this.titleOf(id)) : [];
  });

  constructor() {
    effect(() => {
      const id = this.entry().id;
      // Reload when the cached sheet changes (edited elsewhere).
      const cached = this.bible.details()[id];
      if (cached) {
        this.sheet.set(cached);
      } else {
        void this.bible.detail(id).then((s) => {
          if (this.entry().id === id) {
            this.sheet.set(s);
          }
        });
      }
    });
  }

  protected appearanceTitles(s: Sheet): string {
    return s.appearances.map((a) => this.bible.texts().find((t) => t.id === a.text)?.title || a.text).join(', ');
  }

  protected titleOf(id: string): string {
    return this.bible.byId().get(id)?.title || id;
  }
}
