import { Component, inject, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { arcColor, arcLetter } from './arc-colors';
import { StructureStore } from './structure-store';
import { Button } from '../shared/ui/button';
import { Card } from '../shared/ui/card';
import { List } from '../shared/ui/list';
import { DeleteButton } from '../shared/ui/delete-button';
import { Icon } from '../shared/ui/icon';

/**
 * Narrative arcs and parallel plots (structure.md): every arc of the project, to rename, delete or stress one.
 * A text joins an arc from its details; the panel only shows once an arc exists.
 * An arc is a tag `arc:<name>` on its texts, so it is also readable in the files.
 */
@Component({
  selector: 'wyon-arcs-panel',
  imports: [DeleteButton, Icon, List, Card, Button, TranslocoPipe],
  template: `
    @if (store.arcs().length) {
      <section wyon-card class="arcs" [attr.aria-label]="'structure.arc.all' | transloco" data-testid="arcs">
        <h2>{{ 'structure.arc.all' | transloco }}</h2>
        <ul wyon-list>
          @for (arc of store.arcs(); track arc.name; let i = $index) {
            <li class="row wrap deletable" data-testid="arc">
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
                <button type="button" wyon-button icon [title]="'structure.arc.rename' | transloco" [attr.aria-label]="'structure.arc.rename' | transloco" (click)="renaming.set(arc.name)" data-testid="arc-rename"><svg wyon-icon name="pencil"></svg></button>
              }
              <wyon-delete-button [label]="'structure.arc.delete' | transloco" testId="arc-delete" (pressed)="store.deleteArc(arc.name)" />
            </li>
          }
        </ul>
      </section>
    }
  `,
})
export class ArcsPanel {
  protected readonly store = inject(StructureStore);
  protected readonly renaming = signal<string | null>(null);

  protected color = arcColor;
  protected letter = arcLetter;

  protected val(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  protected async rename(from: string, event: Event): Promise<void> {
    const to = this.val(event);
    this.renaming.set(null);
    await this.store.renameArc(from, to);
  }
}
