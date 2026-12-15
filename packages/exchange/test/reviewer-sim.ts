import JSZip from 'jszip';

/**
 * Test helper: edits an exported .docx the way a reviewer's Word would (tracked changes, comments,
 * silent edits). Produces the same OOXML elements Word writes. Not part of WYON itself.
 */
const RUN = /<w:r>(<w:rPr>(?:(?!<\/w:rPr>).)*<\/w:rPr>)?<w:t xml:space="preserve">([^<]*)<\/w:t><\/w:r>/g;
let counter = 9000;

async function readDoc(zip: JSZip): Promise<string> {
  return zip.file('word/document.xml')!.async('string');
}

function run(rPr: string, text: string, deleted = false): string {
  const tag = deleted ? 'w:delText' : 'w:t';
  return `<w:r>${rPr}<${tag} xml:space="preserve">${text}</${tag}></w:r>`;
}

/** Splits the first run containing `find` into before / middle / after and lets `wrap` build the middle. */
async function splitAt(
  zip: JSZip,
  find: string,
  wrap: (rPr: string, middle: string) => string,
  edit: 'inside' | 'after' = 'inside',
): Promise<void> {
  const xml = await readDoc(zip);
  for (const match of xml.matchAll(RUN)) {
    const [whole, rPr = '', text] = match;
    const at = text.indexOf(find);
    if (at < 0 || match.index === undefined) {
      continue;
    }
    const cut = edit === 'after' ? at + find.length : at;
    const end = edit === 'after' ? cut : at + find.length;
    const before = text.slice(0, cut);
    const middle = text.slice(cut, end);
    const after = text.slice(end);
    const replacement =
      (before ? run(rPr, before) : '') + wrap(rPr, edit === 'after' ? '' : middle) + (after ? run(rPr, after) : '');
    zip.file('word/document.xml', xml.slice(0, match.index) + replacement + xml.slice(match.index + whole.length));
    return;
  }
  throw new Error(`text not found in document: ${find}`);
}

export async function trackReplace(zip: JSZip, find: string, replacement: string, author: string, date = '2026-12-15T10:00:00Z'): Promise<void> {
  const attrs = (): string => `w:id="${counter++}" w:author="${author}" w:date="${date}"`;
  await splitAt(zip, find, (rPr, middle) => {
    const del = `<w:del ${attrs()}>${run(rPr, middle, true)}</w:del>`;
    const ins = replacement ? `<w:ins ${attrs()}>${run(rPr, replacement)}</w:ins>` : '';
    return del + ins;
  });
}

export async function trackInsert(zip: JSZip, after: string, text: string, author: string, date = '2026-12-15T10:00:00Z'): Promise<void> {
  await splitAt(
    zip,
    after,
    (rPr) => `<w:ins w:id="${counter++}" w:author="${author}" w:date="${date}">${run(rPr, text)}</w:ins>`,
    'after',
  );
}

export async function silentReplace(zip: JSZip, find: string, replacement: string): Promise<void> {
  await splitAt(zip, find, (rPr) => run(rPr, replacement));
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

export async function addComment(zip: JSZip, find: string, text: string, author: string, date = '2026-12-15T10:00:00Z'): Promise<number> {
  await ensureCommentsPart(zip);
  const existing = (await zip.file('word/comments.xml')!.async('string')).match(/<w:comment /g)?.length ?? 0;
  const id = 100 + existing;
  await splitAt(zip, find, (rPr, middle) => `<w:commentRangeStart w:id="${id}"/>${run(rPr, middle)}<w:commentRangeEnd w:id="${id}"/><w:r><w:commentReference w:id="${id}"/></w:r>`);
  const comments = await zip.file('word/comments.xml')!.async('string');
  zip.file(
    'word/comments.xml',
    comments.replace(
      '</w:comments>',
      `<w:comment w:id="${id}" w:author="${author}" w:date="${date}"><w:p><w:r><w:t xml:space="preserve">${text}</w:t></w:r></w:p></w:comment></w:comments>`,
    ),
  );
  return id;
}

/** Simulates text copied into another document: bookmarks and custom properties are gone. */
export async function stripMarkers(zip: JSZip): Promise<void> {
  const xml = await readDoc(zip);
  zip.file('word/document.xml', xml.replace(/<w:bookmarkStart [^>]*\/>/g, '').replace(/<w:bookmarkEnd [^>]*\/>/g, ''));
  zip.remove('docProps/custom.xml');
}

/** Simulates a paragraph the reviewer typed from scratch, inserted before the last section properties. */
export async function appendParagraph(zip: JSZip, text: string, author: string, tracked = true): Promise<void> {
  const xml = await readDoc(zip);
  const body = tracked
    ? `<w:ins w:id="${counter++}" w:author="${author}" w:date="2026-12-15T10:00:00Z">${run('', text)}</w:ins>`
    : run('', text);
  zip.file('word/document.xml', xml.replace('<w:sectPr>', `<w:p>${body}</w:p><w:sectPr>`));
}

export async function load(buffer: Uint8Array): Promise<JSZip> {
  return JSZip.loadAsync(buffer);
}

export async function save(zip: JSZip): Promise<Uint8Array> {
  return zip.generateAsync({ type: 'uint8array' });
}
