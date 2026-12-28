import type { AppOps } from './app-ops';
import type { ConsistencyReport } from './consistency';
import type { ExportFormat, ExportRequest } from './export/export';
import type { FeedbackRoundSummary } from './feedback/model';
import type { ProjectMeta } from './meta';
import type { CreateProjectInput, ProjectOps } from './ops';
import type { MigrationNotice } from './project-service';

/** A project the shell has open: the consistency report (D55) comes with it, it never blocks. */
export type OpenedProject = ConsistencyReport & {
  readonly folder: string;
  readonly meta: ProjectMeta;
  /** Set when the project was upgraded to the current file format while opening. */
  readonly migrated?: MigrationNotice;
  /** Number of notes left in the inbox that became idea sheets while opening. Absent when none. */
  readonly adopted?: number;
};

/** Where an opened project goes when the window already has one. */
export type OpenTarget = 'same-window' | 'new-window';

/**
 * What opening a project came to: it `opened` in this window, it was already open `elsewhere`
 * (that window is brought to the front), or the author must `ask` where it goes (see `resolvePendingOpen`).
 */
export type OpenOutcome =
  | { readonly kind: 'opened'; readonly project: OpenedProject }
  | { readonly kind: 'elsewhere' }
  | { readonly kind: 'ask'; readonly title: string }
  /** Nothing was created: `folder` is the chosen folder or, when `nested`, one above it, and already holds a project. */
  | { readonly kind: 'exists'; readonly folder: string; readonly nested: boolean };

/** A file written by an export, in the place the author chose. */
export interface ExportResult {
  readonly format: ExportFormat;
  /** Where the shell wrote it, for display only. */
  readonly path: string;
  readonly bytes: number;
  /** Texts in the file. */
  readonly texts: number;
}

/** A right click in the window, as the shell saw it (it alone knows what the spell checker flagged). */
export interface ContextMenuRequest {
  /** Where the pointer was, in CSS pixels of the window. */
  readonly x: number;
  readonly y: number;
  /** The misspelled word under the pointer, empty when there is none. */
  readonly word: string;
  /** What the spell checker proposes instead of `word`. */
  readonly suggestions: readonly string[];
}

/** The dictionary a word is added to: the one of the open project, or the one of every project. */
export type DictionaryScope = 'project' | 'global';

/**
 * What the interface may ask of the shell. The only contract between the two (T35).
 * The shell holds the open project: the operations below apply to it and no folder path ever
 * comes from the interface.
 */
export interface WyonApi extends ProjectOps, AppOps {
  /** Asks the author for a project folder, opens it and checks it. Null when the dialog is cancelled. */
  openProject(): Promise<OpenOutcome | null>;
  /** Asks the author for a folder and creates a new project in it. Null when the dialog is cancelled. */
  createProject(input: CreateProjectInput): Promise<OpenOutcome | null>;
  /** Opens the project that made `createProject` answer `exists`. Refused when there is none. */
  openExistingProject(): Promise<OpenOutcome | null>;
  /** Opens a project of the recent list (`listRecentProjects`). Refused for any other folder. Null when it no longer opens. */
  openRecentProject(folder: string): Promise<OpenOutcome | null>;
  /** Settles an `ask` outcome: open the pending project in this or a new window, or `cancel`. Null when cancelled or nothing is pending. */
  resolvePendingOpen(target: OpenTarget | 'cancel'): Promise<OpenOutcome | null>;
  /** The project open in the calling window, if any: lets a window restore its state after a reload. */
  getOpenedProject(): Promise<OpenedProject | null>;
  /** Closes the open project, if any. */
  closeProject(): Promise<void>;
  /**
   * Exports the open project: asks the author where to save the file, writes it, returns what was written.
   * Null when the dialog is cancelled. A PDF is printed by the shell from the HTML of the book.
   */
  exportProject(request: ExportRequest): Promise<ExportResult | null>;
  /**
   * Asks the author for an annotated Word file, reads it and keeps its feedback in the project (D93).
   * Null when the dialog is cancelled.
   */
  importWord(): Promise<FeedbackRoundSummary | null>;
  /** Calls `listener` on every right click the page did not take for itself. Returns how to stop. */
  onContextMenu(listener: (request: ContextMenuRequest) => void): () => void;
  /** Replaces the misspelled word of the last right click. */
  replaceMisspelling(word: string): Promise<void>;
  /** Adds a word to a dictionary; the spell checker accepts it at once. `project` needs an open project. */
  addWord(word: string, scope: DictionaryScope): Promise<void>;
}
