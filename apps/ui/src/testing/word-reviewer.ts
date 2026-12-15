import JSZip from 'jszip';

/**
 * Test helper: edits an exported .docx the way a reviewer's Word would (tracked changes, comments). Produces the
 * same OOXML elements Word writes. Not part of WYON itself.
 */
const RUN = /<w:r>(<w:rPr>(?:(?!<\/w:rPr>).)*<\/w:rPr>)?<w:t xml:space="preserve">([^<]*)<\/w:t><\/w:r>/g;
let counter = 9000;

const DATE = '2026-12-15T10:00:00Z';

function run(rPr: string, text: string, deleted = false): string {
  const tag = deleted ? 'w:delText' : 'w:t';
  return `<w:r>${rPr}<${tag} xml:space="preserve">${text}</${tag}></w:r>`;
}

async function splitAt(zip: JSZip, find: string, wrap: (rPr: string, middle: string) => string): Promise<void> {
  const xml = await zip.file('word/document.xml')!.async('string');
  for (const match of xml.matchAll(RUN)) {
    const whole = match[0];
    const rPr = match[1] ?? '';
    const text = match[2] ?? '';
    const at = text.indexOf(find);
    if (at < 0 || match.index === undefined) {
      continue;
    }
    const before = text.slice(0, at);
    const middle = text.slice(at, at + find.length);
    const after = text.slice(at + find.length);
    const replacement = (before ? run(rPr, before) : '') + wrap(rPr, middle) + (after ? run(rPr, after) : '');
    zip.file('word/document.xml', xml.slice(0, match.index) + replacement + xml.slice(match.index + whole.length));
    return;
  }
  throw new Error(`text not found in document: ${find}`);
}

export async function trackReplace(zip: JSZip, find: string, replacement: string, author: string): Promise<void> {
  const attrs = (): string => `w:id="${counter++}" w:author="${author}" w:date="${DATE}"`;
  await splitAt(zip, find, (rPr, middle) => {
    const del = `<w:del ${attrs()}>${run(rPr, middle, true)}</w:del>`;
    const ins = replacement ? `<w:ins ${attrs()}>${run(rPr, replacement)}</w:ins>` : '';
    return del + ins;
  });
}

async function ensureCommentsPart(zip: JSZip): Promise<void> {
  if (zip.file('word/comments.xml')) {
    return;
  }
  zip.file(
    'word/comments.xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:comments xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"></w:comments>',
  );
  const types = await zip.file('[Content_Types].xml')!.async('string');
  zip.file(
    '[Content_Types].xml',
    types.replace('</Types>', '<Override PartName="/word/comments.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.comments+xml"/></Types>'),
  );
  const rels = await zip.file('word/_rels/document.xml.rels')!.async('string');
  zip.file(
    'word/_rels/document.xml.rels',
    rels.replace('</Relationships>', '<Relationship Id="rIdWyonComments" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/comments" Target="comments.xml"/></Relationships>'),
  );
}

export async function addComment(zip: JSZip, find: string, text: string, author: string): Promise<void> {
  await ensureCommentsPart(zip);
  const existing = (await zip.file('word/comments.xml')!.async('string')).match(/<w:comment /g)?.length ?? 0;
  const id = 100 + existing;
  await splitAt(zip, find, (rPr, middle) => `<w:commentRangeStart w:id="${id}"/>${run(rPr, middle)}<w:commentRangeEnd w:id="${id}"/><w:r><w:commentReference w:id="${id}"/></w:r>`);
  const comments = await zip.file('word/comments.xml')!.async('string');
  zip.file(
    'word/comments.xml',
    comments.replace(
      '</w:comments>',
      `<w:comment w:id="${id}" w:author="${author}" w:date="${DATE}"><w:p><w:r><w:t xml:space="preserve">${text}</w:t></w:r></w:p></w:comment></w:comments>`,
    ),
  );
}

/** A paragraph the reviewer typed from scratch: no text of the project holds it, so it cannot be attached. */
export async function appendParagraph(zip: JSZip, text: string, author: string): Promise<void> {
  const xml = await zip.file('word/document.xml')!.async('string');
  const body = `<w:ins w:id="${counter++}" w:author="${author}" w:date="${DATE}">${run('', text)}</w:ins>`;
  zip.file('word/document.xml', xml.replace('<w:sectPr>', `<w:p>${body}</w:p><w:sectPr>`));
}

/** Simulates text copied into another document: the invisible markers are gone, only the text can be matched. */
export async function stripMarkers(zip: JSZip): Promise<void> {
  const xml = await zip.file('word/document.xml')!.async('string');
  zip.file('word/document.xml', xml.replace(/<w:bookmarkStart [^>]*\/>/g, '').replace(/<w:bookmarkEnd [^>]*\/>/g, ''));
  zip.remove('docProps/custom.xml');
}

export const loadDocx = (buffer: Uint8Array): Promise<JSZip> => JSZip.loadAsync(buffer);
export const saveDocx = (zip: JSZip): Promise<Uint8Array> => zip.generateAsync({ type: 'uint8array' });

export type { JSZip };
