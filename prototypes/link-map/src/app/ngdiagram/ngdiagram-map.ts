import { Component, effect, inject, signal, untracked } from '@angular/core';
import {
  Edge,
  LinkingConfig,
  NgDiagramComponent,
  NgDiagramConfig,
  NgDiagramModelService,
  NgDiagramNodeTemplateMap,
  NgDiagramViewportService,
  Node,
  NodeDragEndedEvent,
  EdgeDrawEndedEvent,
  initializeModel,
  provideNgDiagram,
} from 'ng-diagram';
import { Position } from '../core/card.model';
import { LinkMapStore } from '../core/link-map.store';
import { CardNode, CardNodeData } from './card-node';

@Component({
  selector: 'app-ngdiagram-map',
  imports: [NgDiagramComponent],
  providers: [provideNgDiagram()],
  template: `
    <ng-diagram
      [model]="model"
      [config]="config"
      [nodeTemplateMap]="templates"
      (diagramInit)="onInit()"
      (edgeDrawEnded)="onEdgeDrawEnded($event)"
      (nodeDragEnded)="onNodeDragEnded($event)"
    />
    <output class="render">first render: {{ renderMs() ?? '...' }} ms</output>
  `,
  styles: `
    :host {
      display: block;
      height: 100%;
    }
    .render {
      position: absolute;
      right: 8px;
      bottom: 8px;
      padding: 2px 8px;
      background: #111827;
      color: white;
      border-radius: 4px;
      font-size: 0.8rem;
    }
  `,
})
export class NgDiagramMap {
  private readonly store = inject(LinkMapStore);
  private readonly modelService = inject(NgDiagramModelService);
  private readonly viewport = inject(NgDiagramViewportService);
  private readonly startedAt = performance.now();
  private readonly ready = signal(false);

  protected readonly renderMs = signal<number | null>(null);
  protected readonly templates = new NgDiagramNodeTemplateMap([['card', CardNode]]);

  private readonly linking: Partial<LinkingConfig> = {
    // No ports on edges: both ends float on the card border.
    temporaryEdgeDataBuilder: (edge: Edge) => ({ ...edge, sourcePort: undefined }),
    finalEdgeDataBuilder: (edge: Edge) => ({ ...edge, sourcePort: undefined, targetPort: undefined }),
    validateConnection: (source, _sp, target) =>
      source !== null &&
      target !== null &&
      source.id !== target.id &&
      !this.store
        .links()
        .some(
          (link) =>
            (link.source === source.id && link.target === target.id) ||
            (link.source === target.id && link.target === source.id),
        ),
  };

  protected readonly config: NgDiagramConfig = {
    virtualization: { enabled: true },
    linking: this.linking,
  };

  protected readonly model = initializeModel({
    nodes: this.store.cards().map(
      (card): Node<CardNodeData> => ({
        id: card.id,
        type: 'card',
        position: this.store.positions()[card.id],
        // Initial size lets virtualization and zoomToFit work before nodes are measured.
        size: { width: 170, height: 60 },
        data: { title: card.title, cardType: card.type },
      }),
    ),
    edges: this.store.links().map(
      (link): Edge => ({ id: link.id, source: link.source, target: link.target, data: {} }),
    ),
  });

  constructor() {
    effect(() => {
      const visible = this.store.visibleCardIds();
      if (!this.ready()) {
        return;
      }
      const cards = untracked(() => this.store.cards());
      void this.modelService.updateNodes(cards.map((card) => ({ id: card.id, hidden: !visible.has(card.id) })));
    });
  }

  protected async onInit(): Promise<void> {
    this.ready.set(true);
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    await this.viewport.zoomToFit({ padding: 40 });
    this.renderMs.set(Math.round(performance.now() - this.startedAt));
  }

  protected onEdgeDrawEnded(event: EdgeDrawEndedEvent): void {
    if (event.success && event.source && event.target) {
      this.store.addLink(event.source.id, event.target.id);
    }
  }

  protected onNodeDragEnded(event: NodeDragEndedEvent): void {
    if (event.cancelReason) {
      return;
    }
    const moved: Record<string, Position> = {};
    for (const node of event.nodes) {
      moved[node.id] = { x: node.position.x, y: node.position.y };
    }
    this.store.movePositions(moved);
  }
}
