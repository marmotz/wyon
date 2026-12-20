import { Component, computed, inject, input, signal } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import type { DayEntry } from '@wyon/core';
import { LanguageService } from '../core/i18n/i18n';
import { formatDay } from '../shared/ui/date-format';
import { Tooltip } from '../shared/ui/tooltip';
import { buildCalendar, type CalendarCell } from './calendar';

/** The writing calendar (D88): one square per day, darker the more was written, a hint on the hovered day. */
@Component({
  selector: 'wyon-writing-calendar',
  imports: [TranslocoPipe, Tooltip],
  template: `
    <div class="calendar-frame" (pointerleave)="hovered.set(null)">
      <div class="calendar-scroll">
        <div class="calendar" role="img" [attr.aria-label]="'progress.calendar' | transloco" data-testid="calendar">
          @for (week of grid().weeks; track week[0].date) {
            <div class="calendar-week">
              @for (cell of week; track cell.date) {
                <span
                  class="calendar-cell"
                  [class.out]="!cell.inRange"
                  [attr.data-level]="cell.level"
                  [attr.data-date]="cell.date"
                  (pointerenter)="show(cell, $event)"
                  (pointerleave)="hovered.set(null)"
                  data-testid="calendar-cell"
                ></span>
              }
            </div>
          }
        </div>
      </div>
      @if (hint(); as h) {
        <wyon-tooltip [text]="h.text" [x]="h.x" [y]="h.y" [align]="h.align" data-testid="calendar-tooltip" />
      }
    </div>
    <p class="muted small row legend">
      <span>{{ 'progress.calendar-less' | transloco }}</span>
      @for (level of levels; track level) {
        <span class="calendar-cell" [attr.data-level]="level"></span>
      }
      <span>{{ 'progress.calendar-more' | transloco }}</span>
    </p>
  `,
  styles: `
    :host { display: block; }
    .calendar-frame { position: relative; }
    .calendar-scroll { overflow-x: auto; padding: 2px; } /* room for the hover outline of the edge squares */
    /* The weeks share the whole width; under 40rem the squares would get too small to aim at. */
    .calendar { display: flex; gap: 3px; min-width: 40rem; }
    .calendar-week { display: flex; flex: 1 1 0; min-width: 0; flex-direction: column; gap: 3px; }
    .calendar-cell { display: block; width: 100%; aspect-ratio: 1; border-radius: 3px; background: var(--surface-2); }
    .calendar-week .calendar-cell:hover { outline: 1px solid var(--text); }
    .calendar-cell.out { visibility: hidden; }
    .calendar-cell[data-level='1'] { background: color-mix(in srgb, var(--accent) 25%, var(--surface-2)); }
    .calendar-cell[data-level='2'] { background: color-mix(in srgb, var(--accent) 50%, var(--surface-2)); }
    .calendar-cell[data-level='3'] { background: color-mix(in srgb, var(--accent) 75%, var(--surface-2)); }
    .calendar-cell[data-level='4'] { background: var(--accent); }
    .legend { justify-content: flex-end; gap: 0.25rem; margin: 0.5rem 0 0; }
    .legend .calendar-cell { width: 11px; }
  `,
})
export class WritingCalendar {
  private readonly transloco = inject(TranslocoService);
  private readonly language = inject(LanguageService);

  readonly entries = input.required<readonly DayEntry[]>();
  readonly today = input.required<string>();
  readonly weeks = input(53);

  protected readonly levels = [0, 1, 2, 3, 4];
  protected readonly grid = computed(() => buildCalendar(this.entries(), this.today(), this.weeks()));
  protected readonly hovered = signal<{ cell: CalendarCell; x: number; y: number; align: number } | null>(null);
  /** The hovered day in the interface language; follows a language switch. */
  protected readonly hint = computed(() => {
    this.language.active();
    const h = this.hovered();
    if (!h) {
      return null;
    }
    // noon, local time: a bare day would be read as UTC midnight and shift west of Greenwich
    const date = formatDay(`${h.cell.date}T12:00:00`, this.transloco.getActiveLang());
    return { ...h, text: this.transloco.translate('progress.calendar-day', { date, count: h.cell.net }) };
  });

  protected show(cell: CalendarCell, event: Event): void {
    const target = event.target as HTMLElement;
    const frame = target.closest('.calendar-frame')!.getBoundingClientRect();
    const box = target.getBoundingClientRect();
    const x = box.left + box.width / 2 - frame.left;
    this.hovered.set({ cell, x, y: box.top - frame.top, align: frame.width ? Math.round((x / frame.width) * 100) : 50 });
  }
}
