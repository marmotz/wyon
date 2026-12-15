import type { ConsistencyReport } from './consistency';
import type { ProjectMeta } from './meta';
import type { CreateProjectInput, ProjectOps } from './ops';

/** A project the shell has open: the consistency report (D55) comes with it, it never blocks. */
export type OpenedProject = ConsistencyReport & {
  readonly folder: string;
  readonly meta: ProjectMeta;
};

/**
 * What the interface may ask of the shell. The only contract between the two (T35).
 * The shell holds the open project: the operations below apply to it and no folder path ever
 * comes from the interface.
 */
export interface WyonApi extends ProjectOps {
  /** Asks the author for a project folder, opens it and checks it. Null when the dialog is cancelled. */
  openProject(): Promise<OpenedProject | null>;
  /** Asks the author for a folder and creates a new project in it. Null when the dialog is cancelled. */
  createProject(input: CreateProjectInput): Promise<OpenedProject | null>;
  /** Closes the open project, if any. */
  closeProject(): Promise<void>;
}
