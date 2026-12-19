import { Component, computed, effect, inject, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ProjectState } from '../core/project/project-state';
import { ArcsPanel } from './arcs-panel';
import { ChronologyStrip } from './chronology-strip';
import { NarrativeStrip } from './narrative-strip';
import { NodeDetails } from './node-details';
import { PlanTree } from './plan-tree.component';
import { StructureStore, type StructureView } from './structure-store';
import { Button } from '../shared/ui/button';
import { Tabs, type TabItem } from '../shared/ui/tabs';
import { PageHeader } from '../shared/ui/page-header';

/**
 * Structure space (structure.md): the plan as a tree, the narrative strip and the chronological strip, the two
 * orders of the texts, and the narrative arcs. Mouse first (drag and drop), with a keyboard twin for every move.
 */
@Component({
  selector: 'wyon-structure',
  imports: [PageHeader, Button, Tabs, TranslocoPipe, PlanTree, NarrativeStrip, ChronologyStrip, NodeDetails, ArcsPanel],
  template: `
    <section class="page structure" data-testid="structure">
      <wyon-page-header [heading]="'nav.structure' | transloco" actions>
        <button type="button" wyon-button (click)="store.createSection()" data-testid="new-section">{{ 'structure.new-section' | transloco }}</button>
        <button type="button" wyon-button variant="primary" (click)="store.createText()" data-testid="new-text">{{ 'structure.new-text' | transloco }}</button>
      </wyon-page-header>

      <wyon-tabs [label]="'structure.views' | transloco" [items]="viewTabs()" [active]="store.view()" (picked)="pickView($event)" />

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
  private readonly views: readonly StructureView[] = ['tree', 'narrative', 'chronology'];
  private readonly transloco = inject(TranslocoService);
  private readonly lang = toSignal(this.transloco.langChanges$);
  protected readonly viewTabs = computed<TabItem[]>(() => {
    this.lang();
    return this.views.map((view) => ({ id: view, label: this.transloco.translate(`structure.view.${view}`), testId: `view-${view}` }));
  });

  protected pickView(id: string): void {
    this.store.view.set(id as StructureView);
  }

  constructor() {
    // Reloaded when the project says something changed elsewhere (a text written, a sheet changed).
    effect(() => {
      this.project.revision();
      untracked(() => void this.store.load());
    });
  }
}
