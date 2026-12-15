import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { exportEpub, exportMarkdown, exportPdfHtml, exportPlainText } from '../src/index.js';
import { BOOK } from './sample.js';

describe('markdown', () => {
  it('writes headings by depth, footnotes and never author notes', () => {
    const md = exportMarkdown(BOOK);
    expect(md).toContain('# Part one\n');
    expect(md).toContain('## The harbour\n');
    expect(md).toContain('## Chapter two\n');
    expect(md).toContain('### The letter\n');
    expect(md).toContain('dawn, [^1]counting the boats.');
    expect(md).toContain('[^1]: The harbour was rebuilt in 1953.');
    expect(md).not.toContain('SECRET');
  });

  it('escapes markdown syntax in prose', () => {
    const md = exportMarkdown([{ kind: 'text', id: 'a', title: 'T', paragraphs: [['2 * 3 = _six_ [x]']] }]);
    expect(md).toContain('2 \\* 3 = \\_six\\_ \\[x\\]');
  });

  it('places notes at the end of the book on request', () => {
    const md = exportMarkdown(BOOK, { notes: 'book-end' });
    expect(md.indexOf('[^1]:')).toBeGreaterThan(md.indexOf('The letter'));
  });

  it('returns an empty string for an empty book', () => {
    expect(exportMarkdown([])).toBe('');
  });
});

describe('plain text', () => {
  it('writes underlined titles and numbered notes', () => {
    const txt = exportPlainText(BOOK);
    expect(txt).toContain('Part one\n========');
    expect(txt).toContain('The harbour\n-----------');
    expect(txt).toContain('dawn, [1]counting the boats.');
    expect(txt).toContain('[1] The harbour was rebuilt in 1953.');
    expect(txt).not.toContain('SECRET');
  });

  it('places notes at the end of the top-level chapter', () => {
    const txt = exportPlainText(BOOK, { notes: 'chapter-end' });
    expect(txt.indexOf('[1] The harbour')).toBeGreaterThan(txt.indexOf('When he finally did'));
  });
});

describe('pdf html', () => {
  const html = exportPdfHtml(BOOK, { meta: { title: 'My <Book>', author: 'Ann', language: 'fr' } });

  it('is a printable document using the profile', () => {
    expect(html).toContain('<!DOCTYPE html>');
    expect(html).toContain('<html lang="fr">');
    expect(html).toContain('<title>My &lt;Book&gt;</title>');
    expect(html).toContain('@page { size: A4; margin: 2.5cm; }');
    expect(html).toContain('font-family: "Times New Roman"');
    expect(html).toContain('line-height: 2.00');
    expect(html).toContain('<h1>Part one</h1>');
    expect(html).toContain('<h3>The letter</h3>');
    expect(html).toContain('<sup><a href="#note-1"');
    expect(html).toContain('The harbour was rebuilt in 1953.');
    expect(html).not.toContain('SECRET');
  });

  it('escapes HTML in text', () => {
    const out = exportPdfHtml([{ kind: 'text', id: 'a', title: 'A & B', paragraphs: [['x < y']] }], { meta: { title: 't' } });
    expect(out).toContain('<h1>A &amp; B</h1>');
    expect(out).toContain('<p>x &lt; y</p>');
  });
});

describe('epub', () => {
  const build = async (): Promise<JSZip> =>
    JSZip.loadAsync(await exportEpub(BOOK, { meta: { title: 'My Book', author: 'Ann', language: 'en' }, now: new Date('2026-12-15T10:00:00.123Z') }));

  it('has the mandatory container structure, with mimetype first and stored', async () => {
    const zip = await build();
    expect(Object.keys(zip.files)[0]).toBe('mimetype');
    expect(await zip.file('mimetype')!.async('string')).toBe('application/epub+zip');
    expect(await zip.file('META-INF/container.xml')!.async('string')).toContain('OEBPS/content.opf');
  });

  it('declares metadata, navigation and one spine entry per top-level node', async () => {
    const zip = await build();
    const opf = await zip.file('OEBPS/content.opf')!.async('string');
    expect(opf).toContain('<dc:title>My Book</dc:title>');
    expect(opf).toContain('<dc:creator>Ann</dc:creator>');
    expect(opf).toContain('<meta property="dcterms:modified">2026-12-15T10:00:00Z</meta>');
    expect(opf).toContain('properties="nav"');
    expect(opf.match(/<itemref /g)).toHaveLength(1);
    const nav = await zip.file('OEBPS/nav.xhtml')!.async('string');
    expect(nav).toContain('epub:type="toc"');
    expect(nav).toContain('<a href="chapter-1.xhtml#h1">Part one</a><ol><li><a href="chapter-1.xhtml#h2">The harbour</a></li>');
  });

  it('writes the content with footnotes and no author notes', async () => {
    const zip = await build();
    const chapter = await zip.file('OEBPS/chapter-1.xhtml')!.async('string');
    expect(chapter).toContain('<h1 id="h1">Part one</h1>');
    expect(chapter).toContain('href="#note-1"');
    expect(chapter).toContain('The harbour was rebuilt in 1953.');
    for (const name of Object.keys(zip.files)) {
      if (!zip.files[name].dir) {
        expect(await zip.file(name)!.async('string')).not.toContain('SECRET');
      }
    }
  });

  it('splits several top-level nodes into several files', async () => {
    const zip = await JSZip.loadAsync(
      await exportEpub(
        [
          { kind: 'text', id: 'a', title: 'One', paragraphs: [['a']] },
          { kind: 'text', id: 'b', title: 'Two', paragraphs: [['b']] },
        ],
        { meta: { title: 'T' } },
      ),
    );
    expect(zip.file('OEBPS/chapter-2.xhtml')).not.toBeNull();
    expect((await zip.file('OEBPS/content.opf')!.async('string')).match(/<itemref /g)).toHaveLength(2);
  });
});
