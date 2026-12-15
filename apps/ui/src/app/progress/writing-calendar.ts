import { Component, computed, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import type { DayEntry } from '@wyon/core';
import { buildCalendar } from './calendar';

/** The writing calendar (D88): one square per day, darker the more was written. */
@Component({
  selector: 'wyon-writing-calendar',
  imports: [TranslocoPipe],
  template: `
    <div class="calendar" role="img" [attr.aria-label]="'progress.calendar' | transloco" data-testid="calendar">
      @for (week of grid().weeks; track week[0].date) {
        <div class="calendar-week">
          @for (cell of week; track cell.date) {
            <span
              class="calendar-cell"
              [class.out]="!cell.inRange"
              [attr.data-level]="cell.level"
              [attr.data-date]="cell.date"
              [attr.title]="cell.inRange ? cell.date + ': ' + cell.net : null"
              data-testid="calendar-cell"
            ></span>
          }
        </div>
      }
    </div>
    <p class="muted small row">
      <span>{{ 'progress.calendar-less' | transloco }}</span>
      @for (level of levels; track level) {
        <span class="calendar-cell" [attr.data-level]="level"></span>
      }
      <span>{{ 'progress.calendar-more' | transloco }}</span>
    </p>
  `,
  styles: `
    .calendar { display: flex; gap: 2px; overflow-x: auto; padding-bottom: 0.25rem; }
    .calendar-week { display: flex; flex-direction: column; gap: 2px; }
    .calendar-cell { display: inline-block; width: 11px; height: 11px; border-radius: 2px; background: var(--surface-2); }
    .calendar-cell.out { visibility: hidden; }
    .calendar-cell[data-level='1'] { background: color-mix(in srgb, var(--accent) 25%, var(--surface-2)); }
    .calendar-cell[data-level='2'] { background: color-mix(in srgb, var(--accent) 50%, var(--surface-2)); }
    .calendar-cell[data-level='3'] { background: color-mix(in srgb, var(--accent) 75%, var(--surface-2)); }
    .calendar-cell[data-level='4'] { background: var(--accent); }
  `,
})
export class WritingCalendar {
  readonly entries = input.required<readonly DayEntry[]>();
  readonly today = input.required<string>();
  readonly weeks = input(53);

  protected readonly levels = [0, 1, 2, 3, 4];
  protected readonly grid = computed(() => buildCalendar(this.entries(), this.today(), this.weeks()));
}
