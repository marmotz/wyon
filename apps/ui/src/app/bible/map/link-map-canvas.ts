import { Component, inject, viewChild } from '@angular/core';
import { FCanvasComponent, FFlowModule, provideFFlow, withViewportCulling, type FCreateConnectionEvent, type FMoveNodesEvent } from '@foblex/flow';
import { LinkMapStore, type Position } from './link-map.store';

const connectorId = (cardId: string): string => `c-${cardId}`;
const cardIdOf = (connector: string): string => connector.slice(2);

/**
 * The map itself (Foblex Flow, T7). The whole body of a card is the connector, so a line can be drawn from
 * anywhere on the card; the title is the handle that moves it. The store owns the data.
 */
@Component({
  selector: 'wyon-link-map-canvas',
  imports: [FFlowModule],
  providers: [provideFFlow(withViewportCulling())],
  host: { class: 'link-map-canvas' },
  template: `
    <f-flow fDraggable (fCreateConnection)="onCreateConnection($event)" (fMoveNodes)="onMoveNodes($event)" (fFullRendered)="fit()">
      <f-canvas fZoom>
        <f-connection-for-create />
        @for (link of store.visibleLinks(); track link.id) {
          <f-connection [fSourceId]="connectorId(link.source)" [fTargetId]="connectorId(link.target)" />
        }
        @for (card of store.visibleCards(); track card.id) {
          <div
            fNode
            [fNodeId]="card.id"
            [fNodePosition]="position(card.id)"
            fConnectOnNode
            class="map-card"
            [class.selected]="store.selectedId() === card.id"
            [attr.data-type]="card.type"
            [attr.data-testid]="'map-card-' + card.id"
          >
            <div class="map-card-title" fDragHandle (click)="store.select(card.id)">{{ card.title }}</div>
            <div class="map-card-body f-connector" fConnector fConnectorType="source-target" [fConnectorId]="connectorId(card.id)">{{ card.type }}</div>
          </div>
        }
      </f-canvas>
    </f-flow>
  `,
})
export class LinkMapCanvas {
  protected readonly store = inject(LinkMapStore);
  private readonly canvas = viewChild(FCanvasComponent);
  protected readonly connectorId = connectorId;

  protected position(cardId: string): Position {
    return this.store.positions()[cardId] ?? { x: 0, y: 0 };
  }

  protected fit(): void {
    this.canvas()?.fitToScreen({ x: 40, y: 40 }, false, true, 1);
  }

  protected onCreateConnection(event: FCreateConnectionEvent): void {
    if (event.targetId) {
      void this.store.connect(cardIdOf(event.sourceId), cardIdOf(event.targetId));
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
