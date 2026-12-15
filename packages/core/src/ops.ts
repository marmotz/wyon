import type { ConsistencyReport } from './consistency';
import type { Note } from './inbox';
import type { ProjectMeta } from './meta';
import type { PlanSection } from './plan';
import type { Appearance, Sheet } from './sheet';
import type { SheetType } from './sheet-types';
import type { TimelineIssue } from './timeline';
import type { WyonText } from './text';

// ---------- project ----------

export interface CreateProjectInput {
  readonly title: string;
  /** Language of the work. Default `fr`. */
  readonly language?: string;
}

export interface MetaPatch {
  readonly title?: string;
  readonly language?: string;
  /** Null clears. */
  readonly footnotes?: string | null;
  readonly typographyProfile?: Readonly<Record<string, unknown>> | null;
}

export interface RepairResult {
  /** Files rewritten to add the missing side of a link or of an order relation. */
  readonly filesRewritten: number;
}

// ---------- sheets ----------

export interface SheetSummary {
  readonly id: string;
  readonly type: string;
  readonly title: string;
  readonly status?: string;
  readonly tags: readonly string[];
  readonly path: string;
}

export interface CreateSheetInput {
  readonly type: SheetType;
  readonly title?: string;
  readonly status?: string;
  readonly tags?: readonly string[];
  /** Values of the type's fields. Writing is strict: an unknown field or a wrong format is refused. */
  readonly fields?: Readonly<Record<string, unknown>>;
  readonly appearances?: readonly Appearance[];
  readonly body?: string;
}

export interface SheetPatch {
  /** Changing the type keeps every value; those the new type does not know are flagged by the check. */
  readonly type?: SheetType;
  readonly title?: string;
  /** Null clears. */
  readonly status?: string | null;
  readonly tags?: readonly string[];
  /** A null value clears the field. */
  readonly fields?: Readonly<Record<string, unknown>>;
  readonly appearances?: readonly Appearance[];
  readonly body?: string;
}

export interface LinkLabels {
  /** Label written in the first sheet (its own point of view). Undefined keeps it, null clears it. */
  readonly fromA?: string | null;
  /** Label written in the second sheet. Undefined keeps it, null clears it. */
  readonly fromB?: string | null;
}

// ---------- plan and texts ----------

export type PlanViewNode =
  | {
      readonly kind: 'section';
      readonly id: string;
      readonly title: string;
      readonly label?: string;
      readonly summary?: string;
      readonly notes?: string;
      readonly children: readonly PlanViewNode[];
    }
  | {
      readonly kind: 'text';
      readonly id: string;
      readonly title: string;
      readonly label?: string;
      readonly status?: string;
      /** True when the plan lists a text whose file does not exist. */
      readonly missing?: boolean;
    };

export interface TextSummary {
  readonly id: string;
  readonly title: string;
  readonly label?: string;
  readonly status?: string;
  /** False for a text that exists outside the plan. */
  readonly placed: boolean;
  readonly path: string;
}

export interface PlanView {
  /** The hierarchy; its depth-first order is the narrative order. */
  readonly items: readonly PlanViewNode[];
  /** Texts that exist but are not in the plan. */
  readonly unplaced: readonly TextSummary[];
}

export interface Placement {
  /** Section to put it in; null or absent for the root. */
  readonly parentId?: string | null;
  /** Position among the siblings; absent for the end. */
  readonly index?: number;
}

export interface CreateSectionInput extends Placement {
  readonly title: string;
  readonly label?: string;
  readonly summary?: string;
  readonly notes?: string;
}

export interface SectionPatch {
  readonly title?: string;
  /** Null clears. */
  readonly label?: string | null;
  readonly summary?: string | null;
  readonly notes?: string | null;
}

export interface CreateTextInput extends Placement {
  readonly title?: string;
  readonly label?: string;
  readonly status?: string;
  readonly summary?: string;
  readonly tags?: readonly string[];
  readonly body?: string;
  /** False creates a text outside the plan. Default true. */
  readonly attach?: boolean;
}

export interface TextPatch {
  readonly title?: string;
  /** Null clears. */
  readonly label?: string | null;
  readonly status?: string | null;
  readonly summary?: string | null;
  readonly objective?: string | null;
  readonly stakes?: string | null;
  /** Sheet id of the place. */
  readonly location?: string | null;
  /** Sheet ids of the characters present. */
  readonly characters?: readonly string[];
  readonly tags?: readonly string[];
  /** `YYYY`, `YYYY-MM` or `YYYY-MM-DD`. */
  readonly date?: string | null;
}

export type DeleteSectionMode =
  /** The section goes, its children take its place. Default: nothing written is lost. */
  | 'lift'
  /** The section and everything in it, texts included, goes. */
  | 'cascade';

// ---------- chronological order ----------

export interface TimelineItem {
  readonly id: string;
  readonly title: string;
  readonly kind: 'text' | 'sheet';
  readonly date?: string;
}

export interface TimelineView {
  /** Columns in time order; entries of a column are simultaneous or unordered between themselves. */
  readonly columns: readonly (readonly TimelineItem[])[];
  readonly issues: readonly TimelineIssue[];
}

export type OrderRelation = 'before' | 'after' | 'same-time';

// ---------- inbox ----------

export interface NoteSummary {
  readonly id: string;
  readonly created: string;
  readonly deleted?: string;
  /** First line of the note. */
  readonly title: string;
  readonly excerpt: string;
}

export type ClassifyTarget =
  | { readonly kind: 'sheet'; readonly type: SheetType; readonly title?: string }
  | ({ readonly kind: 'text'; readonly title?: string } & Placement);

export interface ClassifyResult {
  readonly kind: 'sheet' | 'text';
  readonly id: string;
  /** True when the note still exists because only a selection was classified. */
  readonly noteKept: boolean;
}

export interface Selection {
  readonly start: number;
  readonly end: number;
}

// ---------- the operations ----------

/**
 * Operations on the project that is open. Arguments and results are plain data (they cross the
 * process boundary). Reading is tolerant (D23), writing is strict: the interface cannot create
 * an inconsistency (D55), and every cross-file link is written on both sides (T16).
 */
export interface ProjectOps {
  getMeta(): Promise<ProjectMeta>;
  updateMeta(patch: MetaPatch): Promise<ProjectMeta>;
  /** Consistency check (D55). Reads, never writes. */
  check(): Promise<ConsistencyReport>;
  /** Adds the missing side of one-sided links and order relations. Deletes nothing. */
  repair(): Promise<RepairResult>;

  listSheets(): Promise<SheetSummary[]>;
  getSheet(id: string): Promise<Sheet>;
  createSheet(input: CreateSheetInput): Promise<Sheet>;
  updateSheet(id: string, patch: SheetPatch): Promise<Sheet>;
  /** Also removes every reference to the sheet from the other files. */
  deleteSheet(id: string): Promise<void>;
  /** Writes the link in both sheets (T16). */
  linkSheets(a: string, b: string, labels?: LinkLabels): Promise<void>;
  unlinkSheets(a: string, b: string): Promise<void>;

  getPlan(): Promise<PlanView>;
  createSection(input: CreateSectionInput): Promise<PlanSection>;
  updateSection(id: string, patch: SectionPatch): Promise<PlanSection>;
  deleteSection(id: string, mode?: DeleteSectionMode): Promise<void>;
  /** Moves a section or a text within the plan; a text outside the plan gets placed. */
  movePlanNode(id: string, placement: Placement): Promise<void>;
  /** Takes a text out of the plan; the text itself stays. */
  detachText(id: string): Promise<void>;

  listTexts(): Promise<TextSummary[]>;
  getText(id: string): Promise<WyonText>;
  createText(input: CreateTextInput): Promise<WyonText>;
  updateText(id: string, patch: TextPatch): Promise<WyonText>;
  /** Saves the prose only; the header is untouched. Nothing is written when nothing changed. */
  saveText(id: string, body: string): Promise<{ readonly changed: boolean }>;
  deleteText(id: string): Promise<void>;

  getTimeline(): Promise<TimelineView>;
  /** `a <relation> b`, written in both entities (texts or event sheets). */
  setOrderRelation(a: string, relation: OrderRelation, b: string): Promise<void>;
  /** Drop gesture: right after `previous` and right before `next` (either may be null). */
  placeInChronology(id: string, previous: string | null, next: string | null): Promise<void>;
  clearOrderRelations(id: string): Promise<void>;

  /** A blank note in one gesture (D91): no title, no category. */
  captureNote(body?: string): Promise<Note>;
  getNote(id: string): Promise<Note>;
  /** Saves the text of a note (continuous save). */
  updateNote(id: string, body: string): Promise<Note>;
  /** Newest first. `query` filters by text. */
  listInbox(query?: string): Promise<NoteSummary[]>;
  /** Passive counter, no reminder (D9). */
  inboxCount(): Promise<number>;
  trashNote(id: string): Promise<void>;
  restoreNote(id: string): Promise<void>;
  listTrash(): Promise<NoteSummary[]>;
  deleteNotePermanently(id: string): Promise<void>;
  emptyTrash(): Promise<number>;
  /**
   * Turns a note (or only a selection of it, D91) into a new sheet or a new text (D17, D92).
   * The element is written before the note is touched, so nothing is lost on a failure.
   */
  classifyNote(id: string, target: ClassifyTarget, selection?: Selection): Promise<ClassifyResult>;
}

const NAMES: Record<keyof ProjectOps, true> = {
  getMeta: true,
  updateMeta: true,
  check: true,
  repair: true,
  listSheets: true,
  getSheet: true,
  createSheet: true,
  updateSheet: true,
  deleteSheet: true,
  linkSheets: true,
  unlinkSheets: true,
  getPlan: true,
  createSection: true,
  updateSection: true,
  deleteSection: true,
  movePlanNode: true,
  detachText: true,
  listTexts: true,
  getText: true,
  createText: true,
  updateText: true,
  saveText: true,
  deleteText: true,
  getTimeline: true,
  setOrderRelation: true,
  placeInChronology: true,
  clearOrderRelations: true,
  captureNote: true,
  getNote: true,
  updateNote: true,
  listInbox: true,
  inboxCount: true,
  trashNote: true,
  restoreNote: true,
  listTrash: true,
  deleteNotePermanently: true,
  emptyTrash: true,
  classifyNote: true,
};

/** Every operation name: the shell registers one IPC channel for each, the preload exposes each. */
export const PROJECT_OPERATION_NAMES = Object.keys(NAMES) as (keyof ProjectOps)[];
