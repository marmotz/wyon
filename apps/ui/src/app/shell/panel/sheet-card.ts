import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import type { Sheet } from '@wyon/core';
import { BibleStore } from '../../bible/bible-store';
import { SheetAvatar } from '../../bible/sheet-avatar';
import { SheetIdentity } from '../../bible/sheet-identity';
import { filledFields } from '../../bible/field-format';
import { LanguageService } from '../../core/i18n/i18n';
import { SheetPanelService, type PanelEntry } from './sheet-panel.service';
import { Button } from '../../shared/ui/button';
import { Chip } from '../../shared/ui/chip';
import { Card } from '../../shared/ui/card';
import { List } from '../../shared/ui/list';

/** One sheet of the panel: identity header with hover actions, then what the sheet says. Links are followable. */
@Component({
  selector: 'wyon-sheet-card',
  imports: [List, Card, Chip, Button, RouterLink, TranslocoPipe, SheetAvatar, SheetIdentity],
  template: `
    <article
      wyon-card
      variant="plain"
      class="sheet-card"
      [class.pinned]="entry().pinned"
      [class.dragging]="dragging()"
      [class.drop-before]="dropHint() === 'before'"
      [class.drop-after]="dropHint() === 'after'"
      [attr.data-testid]="'panel-card-' + entry().id"
      (dragover)="dragOver.emit($event)"
      (drop)="dropped.emit($event)"
    >
      <header class="card-head" draggable="true" (dragstart)="onDragStart($event)" (dragend)="dragEnded.emit()" data-testid="card-head">
        <!-- Not a <button>: browsers do not start the parent's drag from a button. -->
        <div
          role="button"
          tabindex="0"
          class="card-toggle"
          [attr.aria-expanded]="!entry().collapsed"
          (click)="panel.toggleCollapse(entry().id)"
          (keydown.enter)="panel.toggleCollapse(entry().id)"
          (keydown.space)="$event.preventDefault(); panel.toggleCollapse(entry().id)"
          data-testid="card-collapse"
        >
          @if (summary(); as s) {
            <wyon-sheet-identity [sheet]="s" />
          } @else {
            <span class="muted small">{{ 'panel.loading' | transloco }}</span>
          }
        </div>
        <div class="card-actions">
          <button
            type="button"
            wyon-button icon variant="ghost" class="card-pin"
            [class.on]="entry().pinned"
            [attr.aria-pressed]="entry().pinned"
            [attr.aria-label]="(entry().pinned ? 'panel.unpin' : 'panel.pin') | transloco"
            (click)="panel.togglePin(entry().id)"
            data-testid="card-pin"
          >
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M12 17v5" />
              <path d="M9 3h6l-1 7 3 3v2H7v-2l3-3z" />
            </svg>
          </button>
          <a wyon-button icon variant="ghost" [routerLink]="['/bible/sheets', entry().id]" [attr.aria-label]="'panel.edit' | transloco" data-testid="card-edit">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M12 20h9" />
              <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />
            </svg>
          </a>
          <button type="button" wyon-button icon variant="ghost" [attr.aria-label]="'panel.close' | transloco" (click)="panel.close(entry().id)" data-testid="card-close">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M18 6 6 18" />
              <path d="m6 6 12 12" />
            </svg>
          </button>
        </div>
      </header>
      @if (!entry().collapsed) {
        @if (sheet(); as s) {
          <div class="sheet-card-body">
            <p class="card-meta small">
              <span class="muted">{{ 'sheet.type.' + s.type | transloco }}</span>
              @for (t of s.tags; track t) {
                <span wyon-chip hash>{{ t }}</span>
              }
            </p>
            @if (fields().length) {
              <dl class="card-fields">
                @for (f of fields(); track f.def.name) {
                  <dt class="muted small">{{ 'sheet.field.' + f.def.name | transloco }}</dt>
                  <dd>{{ f.text }}</dd>
                }
              </dl>
            }
            @if (s.links.length) {
              <section>
                <h3 class="muted small" data-testid="card-links-title">{{ 'sheet.links' | transloco }}</h3>
                <ul wyon-list class="card-links" data-testid="card-links">
                  @for (l of s.links; track l.to) {
                    <li>
                      @if (summaryOf(l.to); as target) {
                        <wyon-sheet-avatar class="mini" [sheet]="target" />
                      }
                      <button type="button" wyon-button variant="link" (click)="panel.open(l.to)" data-testid="card-follow">
                        {{ titleOf(l.to) }}
                      </button>
                      @if (l.label) {
                        <span class="muted small">{{ l.label }}</span>
                      }
                    </li>
                  }
                </ul>
              </section>
            }
            @if (s.body) {
              <p class="excerpt">{{ s.body }}</p>
            }
            @if (s.appearances.length) {
              <p class="muted small">{{ 'sheet.appearances' | transloco }}: {{ appearanceTitles(s) }}</p>
            }
          </div>
        } @else {
          <p class="muted small card-loading">{{ 'panel.loading' | transloco }}</p>
        }
      }
    </article>
  `,
})
export class SheetCard {
  readonly entry = input.required<PanelEntry>();
  /** Where a dragged card would land relative to this one. */
  readonly dropHint = input<'before' | 'after' | null>(null);
  /** This card is the one being dragged. */
  readonly dragging = input(false);
  readonly dragStarted = output<void>();
  readonly dragOver = output<DragEvent>();
  readonly dropped = output<DragEvent>();
  readonly dragEnded = output<void>();
  protected readonly panel = inject(SheetPanelService);
  private readonly bible = inject(BibleStore);
  private readonly language = inject(LanguageService);
  protected readonly sheet = signal<Sheet | undefined>(undefined);
  protected readonly summary = computed(() => this.bible.byId().get(this.entry().id));
  protected readonly fields = computed(() => {
    const s = this.sheet();
    return s ? filledFields(s, (id) => this.titleOf(id), this.language.active()) : [];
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

  protected onDragStart(event: DragEvent): void {
    event.dataTransfer?.setData('text/plain', this.entry().id);
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move';
    }
    this.dragStarted.emit();
  }

  protected appearanceTitles(s: Sheet): string {
    return s.appearances.map((a) => this.bible.texts().find((t) => t.id === a.text)?.title || a.text).join(', ');
  }

  protected summaryOf(id: string) {
    return this.bible.byId().get(id);
  }

  protected titleOf(id: string): string {
    return this.bible.byId().get(id)?.title || id;
  }
}
