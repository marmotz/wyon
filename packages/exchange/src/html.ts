import { buildChapters, type Block } from './layout.js';
import { DEFAULT_PROFILE, type BookMeta, type ExportProfile, type NotesPlacement, type SectionNode, type TextNode } from './model.js';

export const escapeHtml = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** XHTML-safe body markup of a chapter (also valid HTML). */
export function blocksToHtml(blocks: readonly Block[], withIds = true): string {
  return blocks
    .map((block) => {
      if (block.kind === 'heading') {
        return `<h${block.level}${withIds ? ` id="${block.id}"` : ''}>${escapeHtml(block.title)}</h${block.level}>`;
      }
      if (block.kind === 'paragraph') {
        const inner = block.inlines
          .map((i) => (i.kind === 'text' ? escapeHtml(i.text) : `<sup><a href="#note-${i.n}" id="ref-${i.n}">${i.n}</a></sup>`))
          .join('');
        return `<p>${inner}</p>`;
      }
      const items = block.entries
        .map((e) => `<li id="note-${e.n}">${escapeHtml(e.text)} <a href="#ref-${e.n}">\u21A9</a></li>`)
        .join('');
      return `<ol class="notes" start="${block.entries[0]?.n ?? 1}">${items}</ol>`;
    })
    .join('\n');
}

/** CSS derived from a typography profile. Half-points to points, twips to points. */
export function profileCss(profile: ExportProfile): string {
  return [
    `body { font-family: "${profile.font}", serif; font-size: ${profile.size / 2}pt; line-height: ${(profile.lineTwips / 240).toFixed(2)}; }`,
    `p { margin: 0; text-indent: ${profile.firstLineIndentTwips / 20}pt; }`,
    'h1, h2, h3, h4, h5, h6 { text-indent: 0; page-break-after: avoid; }',
    'ol.notes { font-size: 0.85em; line-height: 1.3; }',
  ].join('\n');
}

export interface PdfHtmlOptions {
  readonly meta: BookMeta;
  readonly profile?: ExportProfile;
  readonly notes?: NotesPlacement;
  /** Page size for `@page`, default `A4`. */
  readonly pageSize?: string;
  /** Margin for `@page`, default `2.5cm`. */
  readonly pageMargin?: string;
}

/**
 * Self-contained printable HTML document. Turning it into a PDF (print to PDF) is done by the shell, not here.
 * Each top-level node starts on a new page.
 */
export function exportPdfHtml(root: readonly (SectionNode | TextNode)[], options: PdfHtmlOptions): string {
  const profile = options.profile ?? DEFAULT_PROFILE;
  const chapters = buildChapters(root, options.notes);
  const body = chapters.map((c) => `<section class="chapter">\n${blocksToHtml(c, false)}\n</section>`).join('\n');
  const lang = options.meta.language ?? 'en';
  return `<!DOCTYPE html>
<html lang="${escapeHtml(lang)}">
<head>
<meta charset="utf-8">
<title>${escapeHtml(options.meta.title)}</title>
${options.meta.author ? `<meta name="author" content="${escapeHtml(options.meta.author)}">\n` : ''}<style>
@page { size: ${options.pageSize ?? 'A4'}; margin: ${options.pageMargin ?? '2.5cm'}; }
${profileCss(profile)}
.chapter { page-break-before: always; }
.chapter:first-child { page-break-before: auto; }
</style>
</head>
<body>
${body}
</body>
</html>
`;
}
