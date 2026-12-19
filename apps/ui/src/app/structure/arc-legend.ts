import { Component, inject, input } from '@angular/core';
import { Button } from '../shared/ui/button';
import type { ArcLane } from './arc-lanes';
import { StructureStore } from './structure-store';

/** The arcs drawn beside a strip; picking one fades the others. */
@Component({
  selector: 'wyon-arc-legend',
  imports: [Button],
  template: `
    @for (arc of lanes(); track arc.name) {
      <button
        type="button"
        wyon-button variant="ghost" size="sm"
        [attr.aria-pressed]="store.focusedArc() === arc.name"
        (click)="store.focusedArc.set(store.focusedArc() === arc.name ? null : arc.name)"
        data-testid="lane-name"
      >
        <span class="arc-dot" [style.background]="arc.color">{{ arc.letter }}</span> {{ arc.name }}
      </button>
    }
  `,
  host: { class: 'lane-legend' },
})
export class ArcLegend {
  protected readonly store = inject(StructureStore);
  readonly lanes = input.required<readonly ArcLane[]>();
}
