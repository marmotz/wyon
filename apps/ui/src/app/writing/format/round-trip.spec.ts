import { describe, expect, it } from 'vitest';
import { createWyonEditor, sheetHref, sheetIdOfHref } from './editor-factory';
import { loadBody, serializeBody } from './document';

const NBSP = '\u00a0';

function roundTrip(source: string): string {
  const editor = createWyonEditor();
  const { notes } = loadBody(editor, source);
  const out = serializeBody(editor, notes);
  editor.destroy();
  return out;
}

describe('file syntax round trip (T15)', () => {
  const cases: Record<string, string> = {
    'plain paragraphs': 'Premier paragraphe.\n\nSecond paragraphe avec **gras** et *italique*.\n',
    'dialogue with em dash': `— Bonjour, dit-il.\n\n— Où vas-tu${NBSP}? demanda-t-elle.\n`,
    'french guillemets and nbsp': `Il dit : «${NBSP}Viens.${NBSP}» Puis il partit…\n`,
    'chapter title': '# Chapitre premier\n\nIl était une fois.\n',
    'sub title': '## Une partie\n\n### Une scène\n\nTexte.\n',
    'scene break': 'Fin de scène.\n\n---\n\nDébut de la suivante.\n',
    'sheet link': 'Elle croisa [Marie](wyon:fiche/01JABC) au marché.\n',
    'footnote reference and definition': 'Un mot[^n1] et un autre.\n\n[^n1]: Note de bas de page.\n',
    'author note with flags': 'Texte[^a1] ici.\n\n[^a1]: {author todo} Vérifier la chronologie.\n',
    'processed review note': 'Texte[^r1] ici.\n\n[^r1]: {review done} Relu par Léa.\n',
    'review comment': 'Il marchait {==lentement==}{>>trop vague<<} vers la porte.\n',
    'comment containing emphasis': 'Un {==passage *marqué*==}{>>à revoir<<} fin.\n',
    'comment next to a link and a note': 'Voir [Marie](wyon:fiche/1) {==ici==}{>>flou<<} puis[^n1].\n\n[^n1]: Note.\n',
  };

  for (const [name, source] of Object.entries(cases)) {
    it(`keeps ${name} identical`, () => {
      expect(roundTrip(source)).toBe(source);
    });
  }

  it('keeps an orphan note definition (tolerant reading, D23)', () => {
    const source = 'Texte sans renvoi.\n\n[^z9]: Note orpheline.\n';
    expect(roundTrip(source)).toBe(source);
  });

  it('reorders definitions by first reference (T40)', () => {
    expect(roundTrip('A[^b] puis B[^a].\n\n[^a]: Deuxième.\n[^b]: Première.\n')).toBe('A[^b] puis B[^a].\n\n[^b]: Première.\n[^a]: Deuxième.\n');
  });

  it('adds the final newline and keeps an empty body empty', () => {
    expect(roundTrip('Juste du texte')).toBe('Juste du texte\n');
    expect(roundTrip('')).toBe('');
  });

  it('does not throw on a broken reference', () => {
    expect(() => roundTrip('Renvoi cassé[^nope] ici.\n')).not.toThrow();
    expect(roundTrip('Renvoi cassé[^nope] ici.\n')).toBe('Renvoi cassé[^nope] ici.\n');
  });

  it('is stable: a second round trip changes nothing', () => {
    const once = roundTrip('— Dit[^n1] {==x==}{>>y<<} [m](wyon:fiche/1).\n\n[^n1]: {author} N.\n');
    expect(roundTrip(once)).toBe(once);
  });

  it('survives a long text', () => {
    const paragraph = (i: number): string => `— Paragraphe ${i} avec [Marie](wyon:fiche/${i}), une note[^n${i}] et {==un passage==}{>>à voir ${i}<<}.`;
    const count = 400;
    const prose = Array.from({ length: count }, (_, i) => paragraph(i)).join('\n\n');
    const notes = Array.from({ length: count }, (_, i) => `[^n${i}]: Note ${i}.`).join('\n');
    const source = `${prose}\n\n${notes}\n`;
    expect(roundTrip(source)).toBe(source);
  });
});

describe('document model', () => {
  it('parses the syntaxes into real nodes and marks, not plain text', () => {
    const editor = createWyonEditor({ content: 'Voir [Marie](wyon:fiche/01J) et {==ceci==}{>>flou<<} puis[^n1].' });
    const json = JSON.stringify(editor.getJSON());
    expect(json).toContain('"type":"footnoteRef"');
    expect(json).toContain('"type":"wyonComment"');
    expect(json).toContain('"text":"flou"');
    expect(json).toContain('wyon:fiche/01J');
    expect(editor.getText()).not.toContain('{==');
    expect(editor.getText()).not.toContain('[^');
    editor.destroy();
  });

  it('does not turn a typed list marker or quote into a block the file cannot hold', () => {
    const editor = createWyonEditor({ content: '- pas une liste\n\n> pas une citation\n' });
    const types = JSON.stringify(editor.getJSON());
    expect(types).not.toContain('bulletList');
    expect(types).not.toContain('blockquote');
    editor.destroy();
  });
});

describe('sheet link targets', () => {
  it('builds and reads the target of a link to a sheet', () => {
    expect(sheetHref('01J')).toBe('wyon:fiche/01J');
    expect(sheetIdOfHref('wyon:fiche/01J')).toBe('01J');
    expect(sheetIdOfHref('https://example.com')).toBeNull();
    expect(sheetIdOfHref(undefined)).toBeNull();
  });
});
