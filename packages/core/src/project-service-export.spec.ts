import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { starter } from '../test/language-helpers';
import { bookProject } from '../test/support';
import { ProjectService } from './project-service';
import { createMemoryStore } from './memory-store';

const text = (content: string | Uint8Array): string => (typeof content === 'string' ? content : new TextDecoder().decode(content));

describe('exports', () => {
  it('refuses to export without an engine, with an unknown format or an unknown selection', async () => {
    const bare = await ProjectService.create(createMemoryStore(), { title: 'x' });
    await expect(bare.buildExport({ format: 'markdown' })).rejects.toMatchObject({ code: 'invalid' });
    const { service } = await bookProject();
    await expect(service.buildExport({ format: 'rtf' as never })).rejects.toMatchObject({ code: 'invalid' });
    await expect(service.buildExport({ format: 'markdown', selection: ['nope'] })).rejects.toMatchObject({ code: 'not-found' });
    await expect(service.buildExport({ format: 'markdown', notes: 'sideways' as never })).rejects.toMatchObject({ code: 'invalid' });
  });

  it('refuses an empty work', async () => {
    const store = createMemoryStore();
    const { engine } = await import('../test/support');
    const empty = await ProjectService.create(store, { title: 'x' }, { exchange: engine });
    await expect(empty.buildExport({ format: 'txt' })).rejects.toThrow(/nothing to export/);
  });

  it('writes Markdown in the order of the plan: headings, footnotes, no working notes, no text outside the plan', async () => {
    const { service, harbour, letter } = await bookProject();
    await service.movePlanNode(letter.id, { parentId: null, index: 0 });
    const artifact = await service.buildExport({ format: 'markdown' });
    expect(artifact).toMatchObject({ format: 'markdown', fileName: 'my-novel.md', mime: 'text/markdown', renderPdf: false, texts: 2 });
    const md = text(artifact.content);
    expect(md.indexOf('The letter')).toBeLessThan(md.indexOf('Part one'));
    expect(md).toContain('# Part one');
    expect(md).toContain('## The harbour');
    expect(md).toContain('dawn, [^1]counting the boats.');
    expect(md).toContain('[^1]: The harbour was rebuilt in 1953.');
    expect(md).not.toContain('SECRET');
    expect(md).not.toContain('Not in the plan');
    expect(harbour.id).toBeDefined();
  });

  it('exports a selection: a section brings its texts, a text keeps its section around it', async () => {
    const { service, part, letter, harbour } = await bookProject();
    const whole = text((await service.buildExport({ format: 'markdown', selection: [part.id] })).content);
    expect(whole).toContain('The harbour');
    expect(whole).toContain('The letter');
    const one = await service.buildExport({ format: 'markdown', selection: [letter.id] });
    expect(one.texts).toBe(1);
    expect(text(one.content)).toContain('# Part one');
    expect(text(one.content)).toContain('## The letter');
    expect(text(one.content)).not.toContain('The harbour');
    expect(harbour.id).toBeDefined();
  });

  it('puts footnotes where the project setting says, unless the request says otherwise', async () => {
    const { service } = await bookProject();
    const inline = text((await service.buildExport({ format: 'txt' })).content);
    expect(inline.indexOf('[1] The harbour')).toBeLessThan(inline.indexOf('Paul had kept'));
    await service.updateProjectSettings({ footnotes: 'book-end' });
    const end = text((await service.buildExport({ format: 'txt' })).content);
    expect(end.indexOf('[1] The harbour')).toBeGreaterThan(end.indexOf('Paul had kept'));
    const override = text((await service.buildExport({ format: 'txt', notes: 'page' })).content);
    expect(override.indexOf('[1] The harbour')).toBeLessThan(override.indexOf('Paul had kept'));
  });

  it('plain text underlines the titles', async () => {
    const { service } = await bookProject();
    expect(text((await service.buildExport({ format: 'txt' })).content)).toContain('Part one\n========');
  });

  it('writes an ePub with the author and language of the project', async () => {
    const { service } = await bookProject();
    await service.updateProjectSettings({ author: 'Ann Smith' });
    const artifact = await service.buildExport({ format: 'epub' });
    expect(artifact).toMatchObject({ fileName: 'my-novel.epub', mime: 'application/epub+zip' });
    const zip = await JSZip.loadAsync(artifact.content as Uint8Array);
    const opf = await zip.file('OEBPS/content.opf')!.async('string');
    expect(opf).toContain('<dc:creator>Ann Smith</dc:creator>');
    expect(opf).toContain('<dc:language>en-GB</dc:language>');
  });

  it('prepares a printable page for the PDF, with the layout of the profile', async () => {
    const { service } = await bookProject();
    await service.setProjectProfile({ ...starter('fr'), layout: { ...starter('fr').layout, font: 'Garamond', size: 26 } });
    const artifact = await service.buildExport({ format: 'pdf', pageSize: 'A5', pageMargin: '2cm' });
    expect(artifact).toMatchObject({ format: 'pdf', fileName: 'my-novel.pdf', renderPdf: true, mime: 'application/pdf' });
    const html = text(artifact.content);
    expect(html).toContain('@page { size: A5; margin: 2cm; }');
    expect(html).toContain('font-family: "Garamond"');
    expect(html).toContain('font-size: 13pt');
    expect(html).toContain('<h2>The harbour</h2>');
  });

  it('writes Word with real footnotes and never the working notes, and keeps a snapshot of the export', async () => {
    const { service, store, harbour } = await bookProject();
    const artifact = await service.buildExport({ format: 'docx' });
    expect(artifact).toMatchObject({ format: 'docx', fileName: 'my-novel.docx', renderPdf: false, texts: 2 });
    const zip = await JSZip.loadAsync(artifact.content as Uint8Array);
    const footnotes = await zip.file('word/footnotes.xml')!.async('string');
    expect(footnotes).toContain('The harbour was rebuilt in 1953.');
    for (const name of Object.keys(zip.files)) {
      if (!zip.files[name].dir) expect(await zip.file(name)!.async('string')).not.toContain('SECRET');
    }
    const id = artifact.exportId!;
    expect(store.files.get(`.exports/${id}.yaml`)).toContain(`exportId: ${id}`);
    expect(store.files.get(`.exports/${id}/${harbour.id}.md`)).toBe(
      '# The harbour\n\nMarie walked along the harbour at dawn, [^]counting the boats.\n\nThe fog lifted slowly and the old lighthouse appeared above the roofs.\n',
    );
    expect((await service.listExportSnapshots())[0]).toMatchObject({ exportId: id, format: 'docx', texts: [{ id: harbour.id, title: 'The harbour' }, expect.anything()] });
  });

  it('the author can delete the snapshots', async () => {
    const { service, store } = await bookProject();
    const { exportId } = await service.buildExport({ format: 'docx' });
    await service.deleteExportSnapshot(exportId!);
    expect(await service.listExportSnapshots()).toEqual([]);
    expect([...store.files.keys()].filter((p) => p.startsWith('.exports'))).toEqual([]);
    await expect(service.deleteExportSnapshot('../plan')).rejects.toMatchObject({ code: 'invalid' });
  });

  it('other formats keep no snapshot', async () => {
    const { service, store } = await bookProject();
    await service.buildExport({ format: 'markdown' });
    await service.buildExport({ format: 'epub' });
    expect([...store.files.keys()].some((p) => p.startsWith('.exports'))).toBe(false);
  });
});
