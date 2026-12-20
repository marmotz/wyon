import { Component, computed, inject, viewChild } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { FCanvasComponent, FFlowModule, provideFFlow, withViewportCulling, type FCreateConnectionEvent, type FMoveNodesEvent } from '@foblex/flow';
import { Icon } from '../../shared/ui/icon';
import { SheetAvatar } from '../sheet-avatar';
import { LinkMapStore, type Position } from './link-map.store';

const connectorId = (cardId: string): string => `c-${cardId}`;
const cardIdOf = (connector: string): string => connector.slice(2);

/**
 * The map itself (Foblex Flow, T7). The lower part of a card is the connector, a line is drawn from there;
 * the upper part (avatar and name) selects the card and moves it. The store owns the data.
 */
@Component({
  selector: 'wyon-link-map-canvas',
  imports: [FFlowModule, Icon, SheetAvatar, TranslocoPipe],
  providers: [provideFFlow(withViewportCulling())],
  host: { class: 'link-map-canvas' },
  template: `
    <f-flow fDraggable (fCreateConnection)="onCreateConnection($event)" (fMoveNodes)="onMoveNodes($event)" (fFullRendered)="fit()">
      <f-background>
        <f-circle-pattern />
      </f-background>
      <f-canvas fZoom>
        <f-connection-for-create />
        @for (link of store.visibleLinks(); track link.id) {
          <f-connection
            [fSourceId]="connectorId(link.source)"
            [fTargetId]="connectorId(link.target)"
            [class.active]="isSelected(link.source) || isSelected(link.target)"
          />
        }
        @for (card of store.visibleCards(); track card.id) {
          <div
            fNode
            [fNodeId]="card.id"
            [fNodePosition]="position(card.id)"
            fConnectOnNode
            class="map-card"
            [class.selected]="isSelected(card.id)"
            [attr.data-type]="card.type"
            [attr.data-testid]="'map-card-' + card.id"
          >
            <div class="map-card-title" fDragHandle (click)="store.select(card.id)">
              <wyon-sheet-avatar [sheet]="card" />
              <span class="map-card-name">
                <strong>{{ card.title }}</strong>
                <small class="muted">{{ 'sheet.type.' + card.type | transloco }}</small>
              </span>
            </div>
            <div class="map-card-body f-connector" fConnector fConnectorType="source-target" [fConnectorId]="connectorId(card.id)">
              <svg wyon-icon name="graph"></svg>
              <span>{{ 'map.link-count' | transloco: { count: linkCounts().get(card.id) ?? 0 } }}</span>
            </div>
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

  /** Number of links of each card, hidden cards included. */
  protected readonly linkCounts = computed(() => {
    const counts = new Map<string, number>();
    for (const link of this.store.links()) {
      counts.set(link.source, (counts.get(link.source) ?? 0) + 1);
      counts.set(link.target, (counts.get(link.target) ?? 0) + 1);
    }
    return counts;
  });

  protected isSelected(cardId: string): boolean {
    return this.store.selectedId() === cardId;
  }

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
