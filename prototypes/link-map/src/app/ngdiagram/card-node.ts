import { Component, input } from '@angular/core';
import { NgDiagramNodeTemplate, NgDiagramPortComponent, SimpleNode } from 'ng-diagram';
import { CardType } from '../core/card.model';

export interface CardNodeData {
  [key: string]: unknown;
  title: string;
  cardType: CardType;
}

@Component({
  selector: 'app-card-node',
  imports: [NgDiagramPortComponent],
  template: `
    <div class="card">
      <div class="title">{{ node().data.title }}</div>
      <div class="body">
        {{ node().data.cardType }}
        <ng-diagram-port id="whole-card" type="both" side="right" class="port" />
      </div>
    </div>
  `,
  styles: `
    .card {
      width: 170px;
      border: 1px solid #94a3b8;
      border-radius: 6px;
      background: white;
      overflow: hidden;
    }
    .title {
      padding: 4px 8px;
      background: #e2e8f0;
      font-weight: 600;
      cursor: grab;
    }
    .body {
      position: relative;
      padding: 8px;
      min-height: 24px;
      font-size: 0.8rem;
      cursor: crosshair;
    }
    /* The library positions ports on a side with small dots: stretch it over the whole body. */
    .port {
      position: absolute !important;
      inset: 0 !important;
      width: 100% !important;
      height: 100% !important;
      transform: none !important;
      border-radius: 0 !important;
      opacity: 0;
    }
  `,
})
export class CardNode implements NgDiagramNodeTemplate<CardNodeData> {
  readonly node = input.required<SimpleNode<CardNodeData>>();
}
