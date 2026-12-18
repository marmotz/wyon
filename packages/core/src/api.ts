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

/** A file written by an export, in the place the author chose. */
export interface ExportResult {
  readonly format: ExportFormat;
  /** Where the shell wrote it, for display only. */
  readonly path: string;
  readonly bytes: number;
  /** Texts in the file. */
  readonly texts: number;
}

/**
 * What the interface may ask of the shell. The only contract between the two (T35).
 * The shell holds the open project: the operations below apply to it and no folder path ever
 * comes from the interface.
 */
export interface WyonApi extends ProjectOps, AppOps {
  /** Asks the author for a project folder, opens it and checks it. Null when the dialog is cancelled. */
  openProject(): Promise<OpenedProject | null>;
  /** Asks the author for a folder and creates a new project in it. Null when the dialog is cancelled. */
  createProject(input: CreateProjectInput): Promise<OpenedProject | null>;
  /** Opens a project of the recent list (`listRecentProjects`). Refused for any other folder. Null when it no longer opens. */
  openRecentProject(folder: string): Promise<OpenedProject | null>;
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
}
