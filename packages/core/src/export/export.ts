import type { BookMeta, ExportProfile, NotesPlacement, PreviousComment } from '@wyon/exchange';
import type { TypographyProfile } from '../typography/profile';
import { slugify } from '../paths';
import type { BookNodes, ExchangeEngine, ExportSnapshot } from './engine';

export type ExportFormat = 'docx' | 'markdown' | 'txt' | 'epub' | 'pdf';

export const EXPORT_FORMATS: readonly ExportFormat[] = ['docx', 'markdown', 'txt', 'epub', 'pdf'];

/** Where footnotes go, a per-project setting (D44): at the bottom of the page by default. */
export type FootnotePlacement = 'page' | 'chapter-end' | 'book-end';

export const FOOTNOTE_PLACEMENTS: readonly FootnotePlacement[] = ['page', 'chapter-end', 'book-end'];

export function footnotePlacement(value: string | undefined): FootnotePlacement {
  if (value === 'chapter-end' || value === 'book-end') return value;
  return value === 'end' ? 'book-end' : 'page';
}

const NOTES: Record<FootnotePlacement, NotesPlacement> = { page: 'footnote', 'chapter-end': 'chapter-end', 'book-end': 'book-end' };

export interface ExportRequest {
  readonly format: ExportFormat;
  /** Ids of the sections and texts to export; absent or empty exports the whole work. */
  readonly selection?: readonly string[];
  /** Overrides the project setting. */
  readonly notes?: FootnotePlacement;
  /** People the Word file is made for: their earlier feedback and the replies come along (D36). */
  readonly targets?: readonly string[];
  /** PDF only. CSS `@page` values. */
  readonly pageSize?: string;
  readonly pageMargin?: string;
}

/** The result of an export, ready for the shell to write where the author chose. */
export interface ExportArtifact {
  readonly format: ExportFormat;
  readonly fileName: string;
  readonly mime: string;
  /** Text for the text formats and for the PDF page, bytes for Word and ePub. */
  readonly content: string | Uint8Array;
  /** True when `content` is a printable HTML page the shell has to turn into a PDF. */
  readonly renderPdf: boolean;
  /** Word only: identifier written in the file, the key of the snapshot kept in `.exports/` (T24). */
  readonly exportId?: string;
  readonly texts: number;
}

const FILES: Record<ExportFormat, { ext: string; mime: string }> = {
  docx: { ext: 'docx', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
  markdown: { ext: 'md', mime: 'text/markdown' },
  txt: { ext: 'txt', mime: 'text/plain' },
  epub: { ext: 'epub', mime: 'application/epub+zip' },
  pdf: { ext: 'pdf', mime: 'application/pdf' },
};

/** Suggested file name of an export: the title as a file name, with the extension of the format. */
export function exportFileName(title: string, format: ExportFormat): string {
  return `${slugify(title, 'book')}.${FILES[format].ext}`;
}

export function exportProfile(profile: TypographyProfile): ExportProfile {
  const { font, size, firstLineIndentTwips, lineTwips } = profile.layout;
  return { font, size, firstLineIndentTwips, lineTwips };
}

function countTexts(nodes: BookNodes): number {
  return nodes.reduce((n, node) => n + (node.kind === 'text' ? 1 : countTexts(node.children)), 0);
}

export interface ExportInput {
  readonly request: ExportRequest;
  readonly book: BookNodes;
  readonly meta: BookMeta;
  readonly profile: TypographyProfile;
  readonly notes: FootnotePlacement;
  readonly exportId: string;
  readonly previousComments: readonly PreviousComment[];
  readonly now: Date;
}

/** Runs the writer of the requested format. Pure apart from the engine. The Word snapshot is returned for the caller to keep. */
export async function runExport(
  engine: ExchangeEngine,
  input: ExportInput,
): Promise<{ artifact: ExportArtifact; snapshot: ExportSnapshot | null }> {
  const { request, book, meta, profile, now } = input;
  const notes = NOTES[input.notes];
  const layout = exportProfile(profile);
  const base = { format: request.format, fileName: exportFileName(meta.title, request.format), mime: FILES[request.format].mime, texts: countTexts(book) };
  switch (request.format) {
    case 'docx': {
      const { buffer, snapshot } = await engine.exportDocx(book, { exportId: input.exportId, profile: layout, previousComments: input.previousComments, now });
      return { artifact: { ...base, content: buffer, renderPdf: false, exportId: input.exportId }, snapshot };
    }
    case 'markdown':
      return { artifact: { ...base, content: engine.exportMarkdown(book, { notes }), renderPdf: false }, snapshot: null };
    case 'txt':
      return { artifact: { ...base, content: engine.exportPlainText(book, { notes }), renderPdf: false }, snapshot: null };
    case 'epub':
      return { artifact: { ...base, content: await engine.exportEpub(book, { meta, profile: layout, notes, now }), renderPdf: false }, snapshot: null };
    case 'pdf':
      return {
        artifact: {
          ...base,
          content: engine.exportPdfHtml(book, {
            meta,
            profile: layout,
            notes,
            ...(request.pageSize === undefined ? {} : { pageSize: request.pageSize }),
            ...(request.pageMargin === undefined ? {} : { pageMargin: request.pageMargin }),
          }),
          renderPdf: true,
        },
        snapshot: null,
      };
  }
}
