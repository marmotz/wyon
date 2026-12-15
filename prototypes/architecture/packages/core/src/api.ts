import type { ProjectReport } from './project';

/** What the interface may ask of the shell. The only contract between the two (T35). */
export interface WyonApi {
  /** Asks the author for a project folder and checks it. Null when the dialog is cancelled. */
  openProject(): Promise<(ProjectReport & { readonly folder: string }) | null>;
}
