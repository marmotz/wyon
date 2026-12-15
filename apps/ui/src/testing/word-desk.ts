import type { ExportArtifact, WyonApi } from '@wyon/core';
import type { MockApiOptions, PickedFile } from '../app/core/api/mock-api';
import { loadDocx, saveDocx, type JSZip } from './word-reviewer';

/**
 * The shell's file dialogs for tests: the Word export is kept in memory, a "reviewer" edits it, and the edited
 * file is what the import dialog returns.
 */
export interface WordDesk {
  /** Pass to `setupHarness` / `createMockApi`. */
  readonly options: Pick<MockApiOptions, 'saveFile' | 'pickWordFile'>;
  /** Files "written" so far, newest last. */
  readonly saved: ExportArtifact[];
  /** Exports the project to Word, lets `edits` annotate the file, and makes it the file the import dialog returns. */
  review(api: WyonApi, edits: (zip: JSZip) => Promise<void>): Promise<void>;
  /** Makes the next import dialog return nothing (cancelled). */
  cancelNextImport(): void;
}

export function createWordDesk(): WordDesk {
  const saved: ExportArtifact[] = [];
  let toPick: PickedFile | null = null;
  return {
    saved,
    options: {
      saveFile: async (artifact) => {
        saved.push(artifact);
        return `/exports/${artifact.fileName}`;
      },
      pickWordFile: async () => toPick,
    },
    async review(api, edits) {
      await api.exportProject({ format: 'docx' });
      const last = saved.at(-1);
      if (!last || typeof last.content === 'string') {
        throw new Error('the Word export was not saved');
      }
      const zip = await loadDocx(last.content);
      await edits(zip);
      toPick = { buffer: await saveDocx(zip), fileName: 'review.docx' };
    },
    cancelNextImport() {
      toPick = null;
    },
  };
}
