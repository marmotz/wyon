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
import { ToggleAll } from '../shared/ui/toggle-all';

/**
 * Structure space (structure.md): the plan as a tree, the narrative strip and the chronological strip, the two
 * orders of the texts, and the narrative arcs. Mouse first (drag and drop), with a keyboard twin for every move.
 */
@Component({
  selector: 'wyon-structure',
  imports: [ToggleAll, PageHeader, Button, Tabs, TranslocoPipe, PlanTree, NarrativeStrip, ChronologyStrip, NodeDetails, ArcsPanel],
  template: `
    <section class="page structure" data-testid="structure">
      <wyon-page-header [heading]="'nav.structure' | transloco" [hint]="summary()" actions>
        <button type="button" wyon-button (click)="store.createSection()" data-testid="new-section">+ {{ 'structure.new-section' | transloco }}</button>
        <button type="button" wyon-button variant="primary" (click)="store.createText()" data-testid="new-text">+ {{ 'structure.new-text' | transloco }}</button>
      </wyon-page-header>

      <wyon-tabs class="structure-bar" [label]="'structure.views' | transloco" [items]="viewTabs()" [active]="store.view()" (picked)="pickView($event)" />

      <div class="structure-layout">
        <!-- its own grid row, so that the side column starts level with the tree -->
        @if (store.view() === 'tree' && store.sectionIds().length) {
          <div class="tree-tools">
            <wyon-toggle-all [expanded]="store.anyExpanded()" (toggled)="store.toggleAllCollapsed()" testId="toggle-all-sections" />
          </div>
        }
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

  /** Size of the plan, under the title. */
  protected readonly summary = computed(() => {
    this.lang();
    if (!this.store.loaded()) return '';
    return this.transloco.translate('structure.summary-line', { texts: this.store.narrativeIds().length, sections: this.store.sectionIds().length });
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
