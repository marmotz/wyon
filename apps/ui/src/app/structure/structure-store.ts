import { Service, computed, effect, inject, signal, untracked } from '@angular/core';
import {
  arcsOf,
  collectArcs,
  renameArcTag,
  withArc,
  withoutArc,
  type DeleteSectionMode,
  type OrderRelation,
  type Placement,
  type PlanView,
  type TextPatch,
  type TimelineView,
  type WyonText,
} from '@wyon/core';
import { TranslocoService } from '@jsverse/transloco';
import { WYON_API } from '../core/api/wyon-api';
import { ProjectState } from '../core/project/project-state';
import { Notifier } from '../core/util/notifier';
import { chronologyStep } from './chronology';
import { canMoveInto, dropPlacement, flattenTree, locateNode, narrativeTextIds, stepPlacement, type DropEdge, type MoveStep } from './plan-tree';

export type StructureView = 'tree' | 'narrative' | 'chronology';

/**
 * State of the structure space: the plan, both orders (narrative from the plan, chronological from the relations
 * and dates), the texts' details and the narrative arcs. All writing goes through the API, which keeps every link
 * and every relation written on both sides (D49).
 */
@Service()
export class StructureStore {
  private readonly api = inject(WYON_API);
  private readonly project = inject(ProjectState);
  private readonly notifier = inject(Notifier);
  private readonly transloco = inject(TranslocoService);

  readonly plan = signal<PlanView | null>(null);
  readonly timeline = signal<TimelineView | null>(null);
  readonly details = signal<Readonly<Record<string, WyonText>>>({});
  readonly loaded = signal(false);
  readonly view = signal<StructureView>('tree');
  readonly selectedId = signal<string | null>(null);
  readonly collapsed = signal<ReadonlySet<string>>(new Set());
  /** Arc whose line is stressed in the strips; null shows all of them alike. */
  readonly focusedArc = signal<string | null>(null);
  /** Node being dragged (any view). */
  readonly dragId = signal<string | null>(null);

  private folder: string | null = this.project.project()?.folder ?? null;

  readonly items = computed(() => this.plan()?.items ?? []);
  /** Texts in narrative order (T18). */
  readonly narrativeIds = computed(() => narrativeTextIds(this.items()));
  readonly selected = computed(() => {
    const id = this.selectedId();
    return id === null ? null : (locateNode(this.items(), id)?.node ?? null);
  });
  /** Arcs found in the tags of the texts: those of the plan in narrative order, then those still outside it. */
  readonly arcs = computed(() => {
    const ids = [...this.narrativeIds(), ...(this.plan()?.unplaced ?? []).map((t) => t.id)];
    return collectArcs(ids.map((id) => ({ id, tags: this.details()[id]?.tags ?? [] })));
  });
  /** Ids of every section of the plan. */
  readonly sectionIds = computed(() => flattenTree(this.items()).filter((l) => l.node.kind === 'section').map((l) => l.node.id));
  readonly anyExpanded = computed(() => this.sectionIds().some((id) => !this.collapsed().has(id)));

  /** Collapses every section, or expands them all when they are already collapsed. */
  toggleAllCollapsed(): void {
    this.collapsed.set(new Set(this.anyExpanded() ? this.sectionIds() : []));
  }

  /** Visible rows of the tree, depth first, collapsed sections hidden. */
  readonly rows = computed(() => {
    const hidden = this.collapsed();
    const rows = flattenTree(this.items());
    const out: typeof rows = [];
    let skipDepth: number | null = null;
    for (const row of rows) {
      if (skipDepth !== null && row.depth > skipDepth) continue;
      skipDepth = null;
      out.push(row);
      if (row.node.kind === 'section' && hidden.has(row.node.id)) skipDepth = row.depth;
    }
    return out;
  });

  constructor() {
    effect(() => {
      const folder = this.project.project()?.folder ?? null;
      untracked(() => {
        if (folder !== this.folder) {
          this.folder = folder;
          this.plan.set(null);
          this.timeline.set(null);
          this.details.set({});
          this.selectedId.set(null);
          this.loaded.set(false);
        }
      });
    });
  }

  /** Reads the plan, the chronology and the texts again. */
  async load(): Promise<void> {
    const [plan, timeline] = await Promise.all([
      this.notifier.attempt(() => this.api.getPlan()),
      this.notifier.attempt(() => this.api.getTimeline()),
    ]);
    if (!plan) return;
    this.plan.set(plan);
    this.timeline.set(timeline ?? null);
    const ids = [...flattenTree(plan.items).filter((l) => l.node.kind === 'text' && l.node.missing !== true).map((l) => l.node.id), ...plan.unplaced.map((t) => t.id)];
    const texts = await Promise.all(ids.map((id) => this.notifier.attempt(() => this.api.getText(id))));
    this.details.set(Object.fromEntries(texts.filter((t): t is WyonText => t !== undefined).map((t) => [t.id, t])));
    this.loaded.set(true);
    if (this.selectedId() !== null && !this.selected() && !plan.unplaced.some((t) => t.id === this.selectedId())) {
      this.selectedId.set(null);
    }
  }

  /** Reloads the plan and the chronology after a change; texts are refreshed by the operations that edit them. */
  private async refresh(): Promise<void> {
    const [plan, timeline] = await Promise.all([
      this.notifier.attempt(() => this.api.getPlan()),
      this.notifier.attempt(() => this.api.getTimeline()),
    ]);
    if (plan) this.plan.set(plan);
    if (timeline) this.timeline.set(timeline);
    this.project.touch();
  }

  private async run<T>(work: () => Promise<T>): Promise<T | undefined> {
    const result = await this.notifier.attempt(work);
    if (result !== undefined) await this.refresh();
    return result;
  }

  select(id: string | null): void {
    this.selectedId.set(id);
  }

  toggleCollapsed(id: string): void {
    this.collapsed.update((set) => {
      const next = new Set(set);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  // ---------- plan ----------

  async createSection(title: string = this.transloco.translate('structure.new-section-title'), placement: Placement = this.placementForNew()): Promise<string | undefined> {
    const section = await this.run(() => this.api.createSection({ title, ...placement }));
    if (section) this.selectedId.set(section.id);
    return section?.id;
  }

  /** A new text starts outside the plan: the author places it when they know where it goes. */
  async createText(): Promise<string | undefined> {
    const text = await this.run(() => this.api.createText({ attach: false }));
    if (text) {
      this.details.update((d) => ({ ...d, [text.id]: text }));
      this.selectedId.set(text.id);
    }
    return text?.id;
  }

  /** A new section goes into the selected section (at its end), next to the selected text, or at the end of the plan. */
  placementForNew(): Placement {
    const selected = this.selectedId();
    const at = selected === null ? null : locateNode(this.items(), selected);
    if (!at) return { parentId: null };
    if (at.node.kind === 'section') return { parentId: at.node.id };
    return { parentId: at.parentId, index: at.index + 1 };
  }

  async renameNode(id: string, title: string): Promise<void> {
    const at = locateNode(this.items(), id);
    if (at?.node.kind === 'section') {
      await this.run(() => this.api.updateSection(id, { title }));
    } else {
      await this.patchText(id, { title });
    }
  }

  async patchSection(id: string, patch: { label?: string | null; summary?: string | null; notes?: string | null; title?: string }): Promise<void> {
    await this.run(() => this.api.updateSection(id, patch));
  }

  async patchText(id: string, patch: TextPatch): Promise<void> {
    const text = await this.run(() => this.api.updateText(id, patch));
    if (text) this.details.update((d) => ({ ...d, [id]: text }));
  }

  async move(id: string, placement: Placement): Promise<boolean> {
    return (await this.run(async () => {
      await this.api.movePlanNode(id, placement);
      return true;
    })) ?? false;
  }

  /** Drag and drop on the tree or on the narrative strip. */
  async drop(id: string, targetId: string, edge: DropEdge): Promise<boolean> {
    const placement = dropPlacement(this.items(), id, targetId, edge);
    return placement ? this.move(id, placement) : false;
  }

  /** Keyboard twin of drag and drop. */
  async step(id: string, step: MoveStep): Promise<boolean> {
    const placement = stepPlacement(this.items(), id, step);
    return placement ? this.move(id, placement) : false;
  }

  isPlacedText(id: string): boolean {
    return locateNode(this.items(), id)?.node.kind === 'text';
  }

  canDropInto(id: string, sectionId: string | null): boolean {
    return canMoveInto(this.items(), id, sectionId);
  }

  async removeSection(id: string, mode: DeleteSectionMode = 'lift'): Promise<void> {
    await this.run(async () => {
      await this.api.deleteSection(id, mode);
      return true;
    });
    if (this.selectedId() === id) this.selectedId.set(null);
  }

  /** Takes a text out of the plan; the text stays (D17). */
  async detachText(id: string): Promise<void> {
    await this.run(async () => {
      await this.api.detachText(id);
      return true;
    });
  }

  // ---------- chronological order ----------

  /** Drop on the chronological strip: right after `previous` and right before `next` (D43). */
  async placeInChronology(id: string, previous: string | null, next: string | null): Promise<void> {
    await this.run(async () => {
      await this.api.placeInChronology(id, previous, next);
      return true;
    });
    await this.reloadText(id);
  }

  /** Keyboard twin of the drop on the chronological strip: one column earlier or later. */
  async stepChronology(id: string, direction: -1 | 1): Promise<boolean> {
    const move = chronologyStep((this.timeline()?.columns ?? []).map((c) => c.map((i) => i.id)), id, direction);
    if (!move) return false;
    await this.placeInChronology(id, move.previous, move.next);
    return true;
  }

  async setOrderRelation(a: string, relation: OrderRelation, b: string): Promise<void> {
    await this.run(async () => {
      await this.api.setOrderRelation(a, relation, b);
      return true;
    });
    await Promise.all([this.reloadText(a), this.reloadText(b)]);
  }

  async clearOrderRelations(id: string): Promise<void> {
    await this.run(async () => {
      await this.api.clearOrderRelations(id);
      return true;
    });
    await this.reloadText(id);
  }

  private async reloadText(id: string): Promise<void> {
    if (!(id in this.details())) return;
    const text = await this.notifier.attempt(() => this.api.getText(id));
    if (text) this.details.update((d) => ({ ...d, [id]: text }));
  }

  // ---------- arcs (structure.md) ----------

  arcsOfText(id: string): string[] {
    return arcsOf(this.details()[id]?.tags ?? []);
  }

  async addToArc(textId: string, name: string): Promise<void> {
    const clean = name.trim();
    const text = this.details()[textId];
    if (clean === '' || !text) return;
    await this.patchText(textId, { tags: withArc(text.tags, clean) });
  }

  async removeFromArc(textId: string, name: string): Promise<void> {
    const text = this.details()[textId];
    if (text) await this.patchText(textId, { tags: withoutArc(text.tags, name) });
  }

  /** Renames an arc in every text that has it. A name already used merges the two arcs. */
  async renameArc(from: string, to: string): Promise<void> {
    const clean = to.trim();
    if (clean === '' || clean === from) return;
    const arc = this.arcs().find((a) => a.name === from);
    for (const id of arc?.textIds ?? []) {
      await this.patchText(id, { tags: renameArcTag(this.details()[id]?.tags ?? [], from, clean) });
    }
  }

  async deleteArc(name: string): Promise<void> {
    const arc = this.arcs().find((a) => a.name === name);
    for (const id of arc?.textIds ?? []) {
      await this.removeFromArc(id, name);
    }
  }
}
