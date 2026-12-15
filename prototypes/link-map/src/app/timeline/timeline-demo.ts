import { Component, computed, signal } from '@angular/core';
import { TimelineEntry, layoutTimeline, placeBetween, repairTimeline, setRelation } from './timeline';

const SAMPLE: readonly TimelineEntry[] = setRelation(
  setRelation(
    setRelation(
      [
        { id: 'birth', title: 'Marie is born', date: '1950-03-02' },
        { id: 'war', title: 'The war starts', date: '1939' },
        { id: 'meet', title: 'Marie meets Paul' },
        { id: 'wedding', title: 'The wedding' },
        { id: 'storm', title: 'The great storm', date: '1975-06' },
        { id: 'move', title: 'They move away' },
      ],
      'meet',
      'after',
      'birth',
    ),
    'wedding',
    'after',
    'meet',
  ),
  'move',
  'same-time',
  'storm',
);

@Component({
  selector: 'app-timeline-demo',
  template: `
    <section class="demo">
      <div class="controls">
        <button type="button" (click)="breakWith('cycle')">Add a cycle</button>
        <button type="button" (click)="breakWith('date')">Add a date contradiction</button>
        <button type="button" (click)="breakWith('oneSided')">Add a one-sided relation</button>
        <button type="button" (click)="repair()">Repair</button>
        <button type="button" (click)="reset()">Reset</button>
      </div>
      <div class="controls">
        Drop
        <select #moved>
          @for (entry of entries(); track entry.id) {
            <option [value]="entry.id">{{ entry.title }}</option>
          }
        </select>
        after
        <select #previous>
          <option value="">(nothing)</option>
          @for (entry of entries(); track entry.id) {
            <option [value]="entry.id">{{ entry.title }}</option>
          }
        </select>
        and before
        <select #next>
          <option value="">(nothing)</option>
          @for (entry of entries(); track entry.id) {
            <option [value]="entry.id">{{ entry.title }}</option>
          }
        </select>
        <button type="button" (click)="place(moved.value, previous.value || null, next.value || null)">Place</button>
      </div>
      <div class="columns">
        @for (column of layout().columns; track $index) {
          <div class="column">
            @for (id of column; track id) {
              <div class="entry">
                <b>{{ titleOf(id) }}</b>
                <small>{{ dateOf(id) }}</small>
              </div>
            }
          </div>
        }
      </div>
      <h3>Issues ({{ layout().issues.length }})</h3>
      <ul>
        @for (issue of layout().issues; track $index) {
          <li>{{ issue.kind }}: {{ issue.ids.join(', ') }}</li>
        }
      </ul>
    </section>
  `,
  styles: `
    .demo { padding: 1rem; }
    .controls { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; margin-bottom: 0.75rem; }
    .columns { display: flex; gap: 1rem; align-items: flex-start; overflow-x: auto; }
    .column { display: flex; flex-direction: column; gap: 0.5rem; min-width: 10rem; padding: 0.5rem; background: #f1f5f9; border-radius: 6px; }
    .entry { padding: 0.4rem 0.6rem; background: white; border: 1px solid #94a3b8; border-radius: 4px; }
    .entry small { display: block; color: #64748b; }
  `,
})
export class TimelineDemo {
  protected readonly entries = signal<readonly TimelineEntry[]>(SAMPLE);
  protected readonly layout = computed(() => layoutTimeline(this.entries()));

  protected titleOf(id: string): string {
    return this.entries().find((e) => e.id === id)?.title ?? id;
  }

  protected dateOf(id: string): string {
    return this.entries().find((e) => e.id === id)?.date ?? 'no date';
  }

  protected place(id: string, previous: string | null, next: string | null): void {
    this.entries.update((entries) => placeBetween(entries, id, previous, next));
  }

  protected breakWith(kind: 'cycle' | 'date' | 'oneSided'): void {
    this.entries.update((entries) => {
      if (kind === 'cycle') {
        return setRelation(entries, 'wedding', 'before', 'birth');
      }
      if (kind === 'date') {
        return setRelation(entries, 'storm', 'before', 'war');
      }
      return entries.map((e) => (e.id === 'move' ? { ...e, after: [...(e.after ?? []), 'wedding'] } : e));
    });
  }

  protected repair(): void {
    this.entries.update((entries) => repairTimeline(entries));
  }

  protected reset(): void {
    this.entries.set(SAMPLE);
  }
}
