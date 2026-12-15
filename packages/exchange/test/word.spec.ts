import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { bookmarkName, textIdFromBookmark } from '../src/bookmarks.js';
import { exportDocx } from '../src/docx-export.js';
import { importDocx } from '../src/docx-import.js';
import { flattenTexts, paragraphText, type SectionNode, type TextNode } from '../src/model.js';
import { addComment, appendParagraph, load, save, silentReplace, stripMarkers, trackInsert, trackReplace } from './reviewer-sim.js';
import { BOOK } from './sample.js';

const first = async (): ReturnType<typeof exportDocx> => exportDocx(BOOK, { exportId: 'exp-1' });

describe('bookmarks', () => {
  it('round-trips any text id', () => {
    for (const id of ['txt-001', 'a b', 'é-1', 'x_y', '01HZ']) {
      expect(textIdFromBookmark(bookmarkName(id))).toBe(id);
    }
    expect(bookmarkName('txt-001')).toMatch(/^[A-Za-z][A-Za-z0-9_]*$/);
    expect(textIdFromBookmark('_GoBack')).toBeNull();
  });
});

describe('export', () => {
  it('writes real headings, real footnotes, one bookmark per text and the export id', async () => {
    const { buffer } = await first();
    const zip = await JSZip.loadAsync(buffer);
    const xml = await zip.file('word/document.xml')!.async('string');
    expect(xml.match(/w:val="Heading1"/g)).toHaveLength(1);
    expect(xml.match(/w:val="Heading2"/g)).toHaveLength(2);
    expect(xml.match(/w:val="Heading3"/g)).toHaveLength(1);
    expect(xml).toContain('w:name="wyon_txt_x2d_001"');
    expect(xml).toContain('w:name="wyon_txt_x2d_002"');
    expect(xml).toContain('w:footnoteReference');
    expect(await zip.file('word/footnotes.xml')!.async('string')).toContain('The harbour was rebuilt in 1953.');
    expect(await zip.file('docProps/custom.xml')!.async('string')).toContain('<vt:lpwstr>exp-1</vt:lpwstr>');
  });

  it('never exports author notes', async () => {
    const { buffer } = await first();
    const zip = await JSZip.loadAsync(buffer);
    for (const name of Object.keys(zip.files)) {
      if (name.endsWith('.xml')) {
        expect(await zip.file(name)!.async('string')).not.toContain('SECRET');
      }
    }
  });

  it('applies the typography profile', async () => {
    const { buffer } = await exportDocx(BOOK, { exportId: 'e', profile: { font: 'Garamond', size: 26, firstLineIndentTwips: 300, lineTwips: 360 } });
    const xml = await (await JSZip.loadAsync(buffer)).file('word/document.xml')!.async('string');
    expect(xml).toContain('w:ascii="Garamond"');
    expect(xml).toContain('w:firstLine="300"');
    expect(xml).toContain('w:line="360"');
  });

  it('records a snapshot equal to what was exported', async () => {
    const { snapshot } = await first();
    expect(snapshot.exportId).toBe('exp-1');
    expect(snapshot.texts['txt-001'].paragraphs[0]).toBe('Marie walked along the harbour at dawn, [^]counting the boats.');
  });

  it('an untouched export imports with no feedback and no difference', async () => {
    const { buffer, snapshot } = await first();
    const result = await importDocx(buffer, snapshot);
    expect(result).toMatchObject({ exportId: 'exp-1', changes: [], comments: [], untracked: [], authors: [] });
  });
});

describe('import of a reviewed document', () => {
  async function reviewed(): Promise<{ buffer: Uint8Array; snapshot: Awaited<ReturnType<typeof first>>['snapshot'] }> {
    const { buffer, snapshot } = await first();
    const zip = await load(buffer);
    await trackReplace(zip, 'old lighthouse', 'ancient lighthouse', 'Alice');
    await trackInsert(zip, 'slowly', ' and quietly', 'Alice');
    await trackReplace(zip, 'without ever opening it', '', 'Bob');
    await addComment(zip, 'counting the boats', 'Why does she count them?', 'Bob');
    await addComment(zip, 'crumbled', 'Lovely image.', 'Alice');
    return { buffer: await save(zip), snapshot };
  }

  it('finds both authors with their counts', async () => {
    const { buffer, snapshot } = await reviewed();
    const result = await importDocx(buffer, snapshot);
    expect(result.authors).toEqual([
      { name: 'Alice', changes: 2, comments: 1 },
      { name: 'Bob', changes: 1, comments: 1 },
    ]);
  });

  it('reads replacements, insertions and deletions and attaches them by bookmark', async () => {
    const { buffer, snapshot } = await reviewed();
    const { changes } = await importDocx(buffer, snapshot);
    expect(changes).toContainEqual(expect.objectContaining({ kind: 'replacement', author: 'Alice', before: 'old lighthouse', after: 'ancient lighthouse', textId: 'txt-001', how: 'bookmark' }));
    expect(changes).toContainEqual(expect.objectContaining({ kind: 'insertion', author: 'Alice', before: '', after: ' and quietly', textId: 'txt-001' }));
    expect(changes).toContainEqual(expect.objectContaining({ kind: 'replacement', author: 'Alice', before: 'old lighthouse', paragraph: 'The fog lifted slowly and the old lighthouse appeared above the roofs.', offset: 30 }));
    expect(changes).toContainEqual(expect.objectContaining({ kind: 'deletion', author: 'Bob', before: 'without ever opening it', after: '', textId: 'txt-002' }));
  });

  it('reads comments with author, anchor passage and text, attached to the right text', async () => {
    const { buffer, snapshot } = await reviewed();
    const { comments } = await importDocx(buffer, snapshot);
    expect(comments).toContainEqual(expect.objectContaining({ author: 'Bob', text: 'Why does she count them?', anchor: 'counting the boats', textId: 'txt-001', how: 'bookmark' }));
    expect(comments).toContainEqual(expect.objectContaining({ author: 'Alice', text: 'Lovely image.', anchor: 'crumbled', textId: 'txt-002' }));
  });

  it('reports no untracked change when everything was tracked', async () => {
    const { buffer, snapshot } = await reviewed();
    expect((await importDocx(buffer, snapshot)).untracked).toEqual([]);
  });

  it('keeps a change that crosses a footnote reference in its paragraph', async () => {
    const { buffer, snapshot } = await first();
    const zip = await load(buffer);
    await trackReplace(zip, 'counting the boats.', 'watching the gulls.', 'Alice');
    const { changes } = await importDocx(await save(zip), snapshot);
    expect(changes[0]).toMatchObject({ before: 'counting the boats.', after: 'watching the gulls.', textId: 'txt-001' });
  });
});

describe('text modified without tracking', () => {
  it('shows the differences as proposals, attached to the text', async () => {
    const { buffer, snapshot } = await first();
    const zip = await load(buffer);
    await silentReplace(zip, 'twenty years', 'ten years');
    const result = await importDocx(await save(zip), snapshot);
    expect(result.changes).toEqual([]);
    expect(result.untracked).toEqual([{ textId: 'txt-002', before: 'twenty', after: 'ten', prefix: 'Paul had kept the letter for ' }]);
  });

  it('is not triggered by a different export id', async () => {
    const { buffer } = await first();
    const other = await exportDocx(BOOK, { exportId: 'exp-2' });
    const zip = await load(buffer);
    await silentReplace(zip, 'twenty years', 'ten years');
    expect((await importDocx(await save(zip), other.snapshot)).untracked).toEqual([]);
  });

  it('works without any snapshot (changes are only the tracked ones)', async () => {
    const { buffer } = await first();
    const zip = await load(buffer);
    await silentReplace(zip, 'twenty years', 'ten years');
    expect((await importDocx(await save(zip), null)).untracked).toEqual([]);
  });
});

describe('markers lost (text copied into another document)', () => {
  it('attaches feedback by exact paragraph match', async () => {
    const { buffer, snapshot } = await first();
    const zip = await load(buffer);
    await trackReplace(zip, 'Paul', 'Peter', 'Alice');
    await stripMarkers(zip);
    const result = await importDocx(await save(zip), snapshot);
    expect(result.exportId).toBeNull();
    expect(result.changes[0]).toMatchObject({ textId: 'txt-002', how: 'text-match' });
  });

  it('attaches feedback by fuzzy match when the paragraph was edited without tracking', async () => {
    const { buffer, snapshot } = await first();
    const zip = await load(buffer);
    await silentReplace(zip, 'for twenty years', 'for years');
    await addComment(zip, 'crumbled', 'Nice.', 'Alice');
    await stripMarkers(zip);
    const result = await importDocx(await save(zip), snapshot);
    expect(result.comments[0]).toMatchObject({ textId: 'txt-002', how: 'text-match' });
  });

  it('puts unmatched feedback in the unattached list', async () => {
    const { buffer, snapshot } = await first();
    const zip = await load(buffer);
    await appendParagraph(zip, 'A brand new paragraph that exists nowhere in the book.', 'Alice');
    await stripMarkers(zip);
    const result = await importDocx(await save(zip), snapshot);
    expect(result.unattached).toEqual({ changes: 1, comments: 0 });
    expect(result.changes[0]).toMatchObject({ textId: null, how: 'none', kind: 'insertion' });
  });
});

describe('re-export with previous feedback (D36)', () => {
  it('writes comments with replies and status that a re-import reads back', async () => {
    const { buffer } = await exportDocx(BOOK, {
      exportId: 'exp-3',
      previousComments: [
        { id: 1, textId: 'txt-001', quote: 'counting the boats', author: 'Bob', text: 'Why count them?', resolved: true },
        { id: 2, textId: 'txt-001', quote: '', author: 'Author', text: 'To calm herself.', parentId: 1 },
        { id: 3, textId: 'txt-002', quote: 'crumbled', author: 'Alice', text: 'Lovely.' },
      ],
    });
    const { comments } = await importDocx(buffer);
    expect(comments).toHaveLength(3);
    const reply = comments.find((c) => c.author === 'Author')!;
    const parent = comments.find((c) => c.author === 'Bob')!;
    expect(reply.parentId).toBe(parent.id);
    expect(parent.resolved).toBe(true);
    expect(parent.anchor).toBe('counting the boats');
    expect(comments.find((c) => c.author === 'Alice')!.resolved).toBe(false);
  });
});

describe('scale', () => {
  it('exports and imports a 100k-word book with 300 texts quickly', async () => {
    const sentence = 'The quiet river carried the small wooden boat toward the distant grey hills. ';
    const texts: TextNode[] = Array.from({ length: 300 }, (_, i) => ({
      kind: 'text',
      id: `t${i}`,
      title: `Text ${i}`,
      paragraphs: Array.from({ length: 5 }, (_, p) => [`${sentence.repeat(5)}Unique ${i}-${p}.`]),
    }));
    const book: SectionNode[] = [{ kind: 'section', title: 'All', children: texts }];
    expect(flattenTexts(book).reduce((n, t) => n + t.paragraphs.map(paragraphText).join(' ').split(' ').length, 0)).toBeGreaterThan(100_000);
    const t0 = performance.now();
    const { buffer, snapshot } = await exportDocx(book, { exportId: 'big' });
    const exported = performance.now() - t0;
    const zip = await load(buffer);
    await trackReplace(zip, 'Unique 150-2', 'Unique changed', 'Alice');
    const t1 = performance.now();
    const result = await importDocx(await save(zip), snapshot);
    const imported = performance.now() - t1;
    console.log(`scale: export ${Math.round(exported)} ms, import ${Math.round(imported)} ms, size ${Math.round(buffer.length / 1024)} KB`);
    expect(result.changes).toHaveLength(1);
    expect(result.changes[0].textId).toBe('t150');
    expect(exported).toBeLessThan(10_000);
    expect(imported).toBeLessThan(10_000);
  }, 60_000);
});

const soffice = spawnSync('which', ['soffice']).status === 0;
describe.skipIf(!soffice)('opens in a real word processor (LibreOffice, headless)', () => {
  it('opens a reviewed document: tracked change and footnote mark are read', async () => {
    const { buffer } = await first();
    const zip = await load(buffer);
    await trackReplace(zip, 'old lighthouse', 'ancient lighthouse', 'Alice');
    await addComment(zip, 'crumbled', 'Lovely image.', 'Alice');
    const dir = mkdtempSync(join(tmpdir(), 'wyon-word-'));
    writeFileSync(join(dir, 'in.docx'), await save(zip));
    execFileSync('soffice', ['--headless', '--convert-to', 'txt:Text', '--outdir', dir, join(dir, 'in.docx')], { timeout: 120_000, stdio: 'ignore' });
    const text = readFileSync(join(dir, 'in.txt'), 'utf8');
    expect(text).toContain('The harbour');
    expect(text).toContain('old lighthouseancient lighthouse');
    expect(text).toContain('dawn, 1counting');
  }, 150_000);
});
