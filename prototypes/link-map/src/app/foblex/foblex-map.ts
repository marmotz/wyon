import { Component, inject, signal, viewChild } from '@angular/core';
import {
  FCanvasComponent,
  FCreateConnectionEvent,
  FFlowModule,
  FMoveNodesEvent,
  provideFFlow,
  withViewportCulling,
} from '@foblex/flow';
import { Position } from '../core/card.model';
import { LinkMapStore } from '../core/link-map.store';

const connectorId = (cardId: string): string => `c-${cardId}`;
const cardIdOf = (connector: string): string => connector.slice(2);

@Component({
  selector: 'app-foblex-map',
  imports: [FFlowModule],
  providers: [provideFFlow(withViewportCulling())],
  templateUrl: './foblex-map.html',
  styleUrl: './foblex-map.css',
})
export class FoblexMap {
  protected readonly store = inject(LinkMapStore);
  private readonly canvas = viewChild.required(FCanvasComponent);
  private readonly startedAt = performance.now();

  protected readonly renderMs = signal<number | null>(null);

  protected position(cardId: string): Position {
    return this.store.positions()[cardId];
  }

  protected connectorId = connectorId;

  protected onFullRendered(): void {
    this.renderMs.set(Math.round(performance.now() - this.startedAt));
    this.canvas().fitToScreen({ x: 40, y: 40 }, false);
  }

  protected onCreateConnection(event: FCreateConnectionEvent): void {
    if (event.targetId) {
      this.store.addLink(cardIdOf(event.sourceId), cardIdOf(event.targetId));
    }
  }

  protected onMoveNodes(event: FMoveNodesEvent): void {
    const moved: Record<string, Position> = {};
    for (const node of event.nodes) {
      moved[node.id] = node.position;
    }
    this.store.movePositions(moved);
  }
}
