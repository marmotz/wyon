import type {
  BookMeta,
  ExportOptions,
  ExportProfile,
  ExportSnapshot,
  ImportResult,
  NotesPlacement,
  SectionNode,
  TextNode,
} from '@wyon/exchange';

/** A book as the exchange formats take it. */
export type BookNodes = readonly (SectionNode | TextNode)[];

/**
 * The format writers and the Word reader. Implemented by `@wyon/exchange`; the shell passes it in, so the
 * interface bundle never carries the Word and ePub libraries and tests can pass a fake.
 */
export interface ExchangeEngine {
  exportDocx(root: BookNodes, options: ExportOptions): Promise<{ buffer: Uint8Array; snapshot: ExportSnapshot }>;
  importDocx(buffer: Uint8Array, snapshot?: ExportSnapshot | null): Promise<ImportResult>;
  readDocxExportId(buffer: Uint8Array): Promise<string | null>;
  exportMarkdown(root: BookNodes, options?: { notes?: NotesPlacement }): string;
  exportPlainText(root: BookNodes, options?: { notes?: NotesPlacement }): string;
  exportEpub(
    root: BookNodes,
    options: { meta: BookMeta; profile?: ExportProfile; notes?: NotesPlacement; now?: Date },
  ): Promise<Uint8Array>;
  exportPdfHtml(
    root: BookNodes,
    options: { meta: BookMeta; profile?: ExportProfile; notes?: NotesPlacement; pageSize?: string; pageMargin?: string },
  ): string;
}

export type { ExportSnapshot, ImportResult };
