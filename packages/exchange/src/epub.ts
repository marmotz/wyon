import JSZip from 'jszip';
import { escapeHtml, blocksToHtml, profileCss } from './html.js';
import { buildChapters, type Block } from './layout.js';
import { DEFAULT_PROFILE, type BookMeta, type ExportProfile, type NotesPlacement, type SectionNode, type TextNode } from './model.js';

export interface EpubOptions {
  readonly meta: BookMeta;
  /** Unique book identifier; default derived from the title. */
  readonly identifier?: string;
  readonly profile?: ExportProfile;
  readonly notes?: NotesPlacement;
  readonly now?: Date;
}

const XHTML_NS = 'http://www.w3.org/1999/xhtml';

interface NavEntry {
  readonly level: number;
  readonly title: string;
  readonly href: string;
}

/** Builds the nested `<ol>` of the navigation document from a flat, ordered heading list. */
function buildNav(entries: readonly NavEntry[]): string {
  interface Item { entry: NavEntry; children: Item[] }
  const top: Item[] = [];
  const stack: Item[] = [];
  for (const entry of entries) {
    const item: Item = { entry, children: [] };
    while (stack.length > 0 && stack[stack.length - 1].entry.level >= entry.level) {
      stack.pop();
    }
    (stack.length === 0 ? top : stack[stack.length - 1].children).push(item);
    stack.push(item);
  }
  const render = (items: readonly Item[]): string =>
    `<ol>${items.map((i) => `<li><a href="${i.entry.href}">${escapeHtml(i.entry.title)}</a>${i.children.length > 0 ? render(i.children) : ''}</li>`).join('')}</ol>`;
  return render(top);
}

/** EPUB 3 built with jszip: one XHTML file per top-level node, navigation document, stylesheet. */
export async function exportEpub(root: readonly (SectionNode | TextNode)[], options: EpubOptions): Promise<Uint8Array> {
  const { meta } = options;
  const lang = meta.language ?? 'en';
  const slug = meta.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'book';
  const identifier = options.identifier ?? `urn:wyon:${slug}`;
  const modified = (options.now ?? new Date()).toISOString().replace(/\.\d+Z$/, 'Z');
  const chapters = buildChapters(root, options.notes);
  const css = profileCss(options.profile ?? DEFAULT_PROFILE);

  const zip = new JSZip();
  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });
  zip.file(
    'META-INF/container.xml',
    '<?xml version="1.0" encoding="UTF-8"?>\n<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>',
  );
  zip.file('OEBPS/style.css', css);

  const nav: NavEntry[] = [];
  const files: string[] = [];
  chapters.forEach((blocks: Block[], index) => {
    const file = `chapter-${index + 1}.xhtml`;
    files.push(file);
    for (const block of blocks) {
      if (block.kind === 'heading') {
        nav.push({ level: block.level, title: block.title, href: `${file}#${block.id}` });
      }
    }
    const first = blocks.find((b) => b.kind === 'heading');
    const title = first && first.kind === 'heading' ? first.title : meta.title;
    zip.file(
      `OEBPS/${file}`,
      `<?xml version="1.0" encoding="UTF-8"?>\n<html xmlns="${XHTML_NS}" xmlns:epub="http://www.idpf.org/2007/ops" lang="${escapeHtml(lang)}" xml:lang="${escapeHtml(lang)}"><head><meta charset="utf-8"/><title>${escapeHtml(title)}</title><link rel="stylesheet" type="text/css" href="style.css"/></head><body>\n${blocksToHtml(blocks)}\n</body></html>`,
    );
  });

  zip.file(
    'OEBPS/nav.xhtml',
    `<?xml version="1.0" encoding="UTF-8"?>\n<html xmlns="${XHTML_NS}" xmlns:epub="http://www.idpf.org/2007/ops" lang="${escapeHtml(lang)}" xml:lang="${escapeHtml(lang)}"><head><meta charset="utf-8"/><title>${escapeHtml(meta.title)}</title></head><body><nav epub:type="toc" id="toc"><h1>${escapeHtml(meta.title)}</h1>${buildNav(nav)}</nav></body></html>`,
  );

  const manifest = files.map((f, i) => `<item id="c${i + 1}" href="${f}" media-type="application/xhtml+xml"/>`).join('');
  const spine = files.map((_, i) => `<itemref idref="c${i + 1}"/>`).join('');
  zip.file(
    'OEBPS/content.opf',
    `<?xml version="1.0" encoding="UTF-8"?>\n<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid" xml:lang="${escapeHtml(lang)}"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="bookid">${escapeHtml(identifier)}</dc:identifier><dc:title>${escapeHtml(meta.title)}</dc:title><dc:language>${escapeHtml(lang)}</dc:language>${meta.author ? `<dc:creator>${escapeHtml(meta.author)}</dc:creator>` : ''}<meta property="dcterms:modified">${modified}</meta></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="css" href="style.css" media-type="text/css"/>${manifest}</manifest><spine>${spine}</spine></package>`,
  );

  return zip.generateAsync({ type: 'uint8array', mimeType: 'application/epub+zip' });
}
