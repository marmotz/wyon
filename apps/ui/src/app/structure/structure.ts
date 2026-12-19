import { Component, effect, inject, untracked } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ProjectState } from '../core/project/project-state';
import { ArcsPanel } from './arcs-panel';
import { ChronologyStrip } from './chronology-strip';
import { NarrativeStrip } from './narrative-strip';
import { NodeDetails } from './node-details';
import { PlanTree } from './plan-tree.component';
import { StructureStore, type StructureView } from './structure-store';
import { Button } from '../shared/ui/button';

/**
 * Structure space (structure.md): the plan as a tree, the narrative strip and the chronological strip, the two
 * orders of the texts, and the narrative arcs. Mouse first (drag and drop), with a keyboard twin for every move.
 */
@Component({
  selector: 'wyon-structure',
  imports: [Button, TranslocoPipe, PlanTree, NarrativeStrip, ChronologyStrip, NodeDetails, ArcsPanel],
  template: `
    <section class="page structure" data-testid="structure">
      <div class="row wrap">
        <h1 class="grow">{{ 'nav.structure' | transloco }}</h1>
        <button type="button" wyon-button (click)="store.createSection()" data-testid="new-section">{{ 'structure.new-section' | transloco }}</button>
        <button type="button" wyon-button variant="primary" (click)="store.createText()" data-testid="new-text">{{ 'structure.new-text' | transloco }}</button>
      </div>

      <div class="row wrap" role="tablist" [attr.aria-label]="'structure.views' | transloco">
        @for (view of views; track view) {
          <button
            type="button"
            role="tab"
            wyon-button
            [attr.aria-selected]="store.view() === view"
            (click)="store.view.set(view)"
            [attr.data-testid]="'view-' + view"
          >{{ 'structure.view.' + view | transloco }}</button>
        }
      </div>

      <div class="structure-layout">
        <div class="structure-main" role="tabpanel">
          @switch (store.view()) {
            @case ('tree') {
              <wyon-plan-tree />
            }
            @case ('narrative') {
              <wyon-narrative-strip />
            }
            @case ('chronology') {
              <wyon-chronology-strip />
            }
          }
        </div>
        <div class="structure-side">
          <wyon-node-details />
          <wyon-arcs-panel />
        </div>
      </div>
    </section>
  `,
})
export class Structure {
  protected readonly store = inject(StructureStore);
  private readonly project = inject(ProjectState);
  protected readonly views: readonly StructureView[] = ['tree', 'narrative', 'chronology'];

  constructor() {
    // Reloaded when the project says something changed elsewhere (a text written, a sheet changed).
    effect(() => {
      this.project.revision();
      untracked(() => void this.store.load());
    });
  }
}
