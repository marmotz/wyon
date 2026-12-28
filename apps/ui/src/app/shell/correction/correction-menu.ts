import { Component, DestroyRef, inject, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import type { ContextMenuRequest, DictionaryScope } from '@wyon/core';
import { WYON_API } from '../../core/api/wyon-api';
import { ProjectState } from '../../core/project/project-state';
import { Notifier } from '../../core/util/notifier';
import { Button } from '../../shared/ui/button';
import { ContextMenu } from '../../shared/ui/context-menu';

/** The menu of a right click on a misspelled word, in any text field: suggestions and additions to a dictionary. */
@Component({
  selector: 'wyon-correction-menu',
  imports: [ContextMenu, Button, TranslocoPipe],
  template: `
    @if (request(); as r) {
      <wyon-context-menu [x]="r.x" [y]="r.y" testId="correction-menu" (closed)="request.set(null)">
        <!-- the field keeps the focus and the selection: the replacement applies to them -->
        @for (suggestion of r.suggestions; track suggestion) {
          <button type="button" role="menuitem" wyon-button variant="ghost" left block (mousedown)="$event.preventDefault()" (click)="replace(suggestion)" data-testid="correction-suggestion">{{ suggestion }}</button>
        }
        @if (project.isOpen()) {
          <button type="button" role="menuitem" wyon-button variant="ghost" left block (mousedown)="$event.preventDefault()" (click)="add(r.word, 'project')" data-testid="correction-add-project">{{ 'spelling.add-project' | transloco }}</button>
        }
        <button type="button" role="menuitem" wyon-button variant="ghost" left block (mousedown)="$event.preventDefault()" (click)="add(r.word, 'global')" data-testid="correction-add-global">{{ 'spelling.add-global' | transloco }}</button>
      </wyon-context-menu>
    }
  `,
})
export class CorrectionMenu {
  protected readonly project = inject(ProjectState);
  private readonly api = inject(WYON_API);
  private readonly notifier = inject(Notifier);
  protected readonly request = signal<ContextMenuRequest | null>(null);

  constructor() {
    const destroy = inject(DestroyRef);
    destroy.onDestroy(this.api.onContextMenu((request) => this.request.set(request.word ? request : null)));
    // Escape closes this menu only, not the window that holds the field: taken before the document hears it.
    const onEscape = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || !this.request()) return;
      event.preventDefault();
      event.stopPropagation();
      this.request.set(null);
    };
    window.addEventListener('keydown', onEscape, true);
    destroy.onDestroy(() => window.removeEventListener('keydown', onEscape, true));
  }

  protected replace(suggestion: string): void {
    void this.notifier.attempt(() => this.api.replaceMisspelling(suggestion));
  }

  protected add(word: string, scope: DictionaryScope): void {
    void this.notifier.attempt(() => this.api.addWord(word, scope));
  }
}
