import { Component, inject, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import type { ProgressView } from '@wyon/core';
import { StatusStore } from '../core/project/status-store';
import { Button } from '../shared/ui/button';
import { Card } from '../shared/ui/card';
import { Empty } from '../shared/ui/empty';
import { List } from '../shared/ui/list';
import { PageHeader } from '../shared/ui/page-header';
import { StatusChip } from '../shared/ui/status-chip';
import type { TextGroup } from './writing-groups';
import type { TextRemoval } from './writing-removal';
import { DeleteButton } from '../shared/ui/delete-button';

/** The writing space when no text is open: the counters of the day and every text of the plan, one click away. */
@Component({
  selector: 'wyon-writing-home',
  imports: [PageHeader, DeleteButton, Button, Card, Empty, List, StatusChip, TranslocoPipe],
  template: `
    <wyon-page-header actions [heading]="'nav.writing' | transloco">
      <button type="button" wyon-button variant="primary" (click)="newText.emit()" data-testid="new-text">+ {{ 'writing.new-text' | transloco }}</button>
    </wyon-page-header>

    @if (view(); as v) {
      <ul wyon-list class="home-stats" data-testid="writing-stats">
        <li wyon-card><strong>{{ v.totalWords }}</strong><span>{{ 'progress.total' | transloco }}</span></li>
        <li wyon-card>
          <strong>{{ v.today.net }}@if (v.goals.daily; as goal) { <small> / {{ goal.target }}</small> }</strong>
          <span>{{ 'progress.today' | transloco }}</span>
        </li>
        <li wyon-card><strong>{{ v.textCount }}</strong><span>{{ 'home.texts' | transloco: { count: v.textCount } }}</span></li>
      </ul>
    }

    @if (groups().length === 0) {
      <p wyon-empty>{{ 'writing.empty' | transloco }}</p>
    }
    <div data-testid="text-choices">
      @for (group of groups(); track group.id) {
        @if (group.unplaced || group.path.length) {
          <h3>{{ group.unplaced ? ('writing.outline.unplaced' | transloco) : group.path.join(' · ') }}</h3>
        }
        <div class="choices">
          @for (text of group.texts; track text.id) {
            <div class="choice-row deletable">
              <button type="button" wyon-card variant="interactive" class="choice" (click)="picked.emit(text.id)" data-testid="text-choice">
                <span class="choice-title">{{ text.title || ('writing.untitled' | transloco) }}</span>
                @if (text.status; as s) {
                  <span wyon-status-chip [color]="statuses.color(s)">{{ statuses.label(s) }}</span>
                }
                <span class="muted small choice-words">{{ 'writing.words' | transloco: { count: text.words } }}</span>
              </button>
              <wyon-delete-button
                popup="dialog"
                [label]="'writing.text.delete-named' | transloco: { title: text.title || ('writing.untitled' | transloco) }"
                testId="choice-delete"
                (pressed)="removeAsked.emit({ id: text.id, title: text.title, anchor: $event })"
              />
            </div>
          }
        </div>
      }
    </div>
  `,
  styles: `
    :host { display: block; }
    .home-stats { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.75rem; margin: 0 0 1.5rem; }
    .home-stats li { display: flex; flex-direction: column; align-items: center; text-align: center; color: var(--muted); font-size: 0.85rem; }
    .home-stats strong { color: var(--text); font-size: 1.6rem; }
    .home-stats small { color: var(--muted); font-size: 1rem; font-weight: 400; }
    .choices { display: flex; flex-direction: column; gap: 0.5rem; }
    .choice-row { display: flex; align-items: center; gap: 0.4rem; }
    .choices button.choice { min-height: 0; flex: 1 1 auto; min-width: 0; padding: 0.85rem 1.1rem; font: inherit; font-weight: 600; text-align: left; }
    .choice:hover { border-color: var(--accent); }
    .choice-title { flex: 1 1 auto; min-width: 0; overflow-wrap: anywhere; }
    .choice-words { flex: none; font-weight: 400; }
  `,
})
export class WritingHome {
  readonly view = input<ProgressView | null>(null);
  readonly groups = input.required<readonly TextGroup[]>();
  readonly picked = output<string>();
  readonly removeAsked = output<TextRemoval>();
  readonly newText = output<void>();

  protected readonly statuses = inject(StatusStore);
}
