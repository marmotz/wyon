import { Component, computed, inject, input, output } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { Button } from '../shared/ui/button';
import type { TextGroup } from './writing-groups';
import type { TextRemoval } from './writing-removal';
import { DeleteButton } from '../shared/ui/delete-button';
import { revealCurrent } from '../shared/ui/reveal-current';

/** The plan beside the text: every text with its word count, the open one highlighted. */
@Component({
  selector: 'wyon-writing-outline',
  imports: [Button, DeleteButton, TranslocoPipe],
  template: `
    <h2>{{ 'writing.outline.title' | transloco }}</h2>
    @for (group of groups(); track group.id) {
      @if (group.unplaced || group.path.length) {
        <p class="outline-group">{{ group.unplaced ? ('writing.outline.unplaced' | transloco) : group.path.join(' · ') }}</p>
      }
      @for (text of group.texts; track text.id) {
        <div class="outline-item">
          <button type="button" wyon-button variant="ghost" class="outline-row" [attr.aria-current]="text.id === active() ? 'page' : null" (click)="picked.emit(text.id)" data-testid="outline-text">
            <span class="outline-title">{{ text.title || ('writing.untitled' | transloco) }}</span>
            <small>{{ short(text.id === active() ? words() : text.words) }}</small>
          </button>
          <wyon-delete-button
            popup="dialog"
            [label]="'writing.text.delete-named' | transloco: { title: text.title || ('writing.untitled' | transloco) }"
            testId="outline-delete"
            (pressed)="removeAsked.emit({ id: text.id, title: text.title, anchor: $event })"
          />
        </div>
      }
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: 2px; }
    h2 { margin: 0 0.6rem 0.4rem; font-size: 0.7rem; font-weight: 600; letter-spacing: 0.1em; text-transform: uppercase; color: var(--muted); }
    .outline-group { margin: 0.9rem 0.6rem 0.25rem; font-size: 0.8rem; color: var(--muted); }
    .outline-item { display: flex; align-items: center; gap: 0.15rem; }
    .outline-row { flex: 1 1 auto; min-width: 0; justify-content: space-between; text-align: left; gap: 0.5rem; padding: 0.45rem 0.6rem; }
    .outline-row[aria-current] { background: var(--accent-soft); color: var(--accent); font-weight: 600; }
    .outline-title { min-width: 0; overflow-wrap: anywhere; }
    small { color: var(--muted); font-weight: 400; flex: none; }
  `,
})
export class WritingOutline {
  readonly groups = input.required<readonly TextGroup[]>();
  readonly active = input<string | null>(null);
  /** Live word count of the open text. */
  readonly words = input(0);
  readonly picked = output<string>();
  readonly removeAsked = output<TextRemoval>();

  private readonly transloco = inject(TranslocoService);
  private readonly lang = toSignal(this.transloco.langChanges$, { initialValue: this.transloco.getActiveLang() });
  private readonly format = computed(() => new Intl.NumberFormat(this.lang(), { notation: 'compact', maximumFractionDigits: 1 }));

  constructor() {
    revealCurrent(this.active, this.groups, () => '[aria-current]');
  }

  protected short(count: number): string {
    return this.format().format(count);
  }
}
