import { Component, inject, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { Notifier } from '../core/util/notifier';
import { arcColor, arcLetter } from './arc-colors';
import { StructureStore } from './structure-store';
import { Button } from '../shared/ui/button';
import { Card } from '../shared/ui/card';
import { List } from '../shared/ui/list';
import { Empty } from '../shared/ui/empty';

/**
 * Narrative arcs and parallel plots (structure.md): list, rename, delete, and a new arc for the selected text.
 * An arc is a tag `arc:<name>` on its texts, so it is also readable in the files.
 */
@Component({
  selector: 'wyon-arcs-panel',
  imports: [Empty, List, Card, Button, TranslocoPipe],
  template: `
    <section wyon-card class="arcs" [attr.aria-label]="'structure.arcs' | transloco" data-testid="arcs">
      <h2>{{ 'structure.arcs' | transloco }}</h2>
      <ul wyon-list>
        @for (arc of store.arcs(); track arc.name; let i = $index) {
          <li class="row wrap" data-testid="arc">
            <button
              type="button"
              wyon-button variant="ghost" left class="grow"
              [attr.aria-pressed]="store.focusedArc() === arc.name"
              (click)="store.focusedArc.set(store.focusedArc() === arc.name ? null : arc.name)"
              data-testid="arc-focus"
            >
              <span class="arc-dot" [style.background]="color(i)">{{ letter(i) }}</span>
              {{ arc.name }}
              <span class="muted small">{{ 'structure.arc.count' | transloco: { count: arc.textIds.length } }}</span>
            </button>
            @if (renaming() === arc.name) {
              <input
                type="text"
                [value]="arc.name"
                [attr.aria-label]="'structure.arc.rename' | transloco"
                (keydown.enter)="rename(arc.name, $event)"
                (keydown.escape)="renaming.set(null)"
                (blur)="renaming.set(null)"
                data-testid="arc-rename-input"
              />
            } @else {
              <button type="button" wyon-button variant="ghost" class="small" (click)="renaming.set(arc.name)" data-testid="arc-rename">{{ 'structure.arc.rename' | transloco }}</button>
            }
            <button type="button" wyon-button variant="ghost" class="small" (click)="store.deleteArc(arc.name)" data-testid="arc-delete">{{ 'structure.arc.delete' | transloco }}</button>
          </li>
        } @empty {
          <li wyon-empty class="small" data-testid="arcs-empty">{{ 'structure.arc.none' | transloco }}</li>
        }
      </ul>
      <form class="row" (submit)="create($event)">
        <input type="text" [attr.aria-label]="'structure.arc.new' | transloco" [placeholder]="'structure.arc.new' | transloco" [value]="name()" (input)="name.set(val($event))" data-testid="arc-new-name" />
        <button type="submit" wyon-button data-testid="arc-new">{{ 'structure.arc.create' | transloco }}</button>
      </form>
    </section>
  `,
})
export class ArcsPanel {
  protected readonly store = inject(StructureStore);
  private readonly notifier = inject(Notifier);
  protected readonly name = signal('');
  protected readonly renaming = signal<string | null>(null);

  protected color = arcColor;
  protected letter = arcLetter;

  protected val(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  /** The new arc starts with the selected text: an arc with no text would leave no trace in the files. */
  protected async create(event: Event): Promise<void> {
    event.preventDefault();
    const id = this.store.selectedId();
    if (this.name().trim() === '') return;
    if (id === null || !(id in this.store.details())) {
      this.notifier.info('structure.arc.select-first');
      return;
    }
    await this.store.addToArc(id, this.name());
    this.name.set('');
  }

  protected async rename(from: string, event: Event): Promise<void> {
    const to = this.val(event);
    this.renaming.set(null);
    await this.store.renameArc(from, to);
  }
}
