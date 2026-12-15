import { Editor } from '@tiptap/core';
import { createEditor } from './editor-factory';
import { joinFile, parseFile } from './note-syntax';

function roundTrip(source: string): string {
  const parsed = parseFile(source);
  const editor: Editor = createEditor(undefined, parsed.body);
  const out = joinFile({ ...parsed, body: editor.getMarkdown().replace(/\n+$/, '') });
  editor.destroy();
  return out;
}

const NBSP = ' ';

describe('file syntax round trip', () => {
  const cases: Record<string, string> = {
    'plain paragraphs': 'Premier paragraphe.\n\nSecond paragraphe avec **gras** et *italique*.\n',
    'dialogue with em dash': `— Bonjour, dit-il.\n\n— Où vas-tu${NBSP}? demanda-t-elle.\n`,
    'french guillemets and nbsp': `Il dit : «${NBSP}Viens.${NBSP}» Puis il partit…\n`,
    'heading': '# Chapitre premier\n\nIl était une fois.\n',
    'sheet link': 'Elle croisa [Marie](wyon:fiche/01JABC) au marché.\n',
    'footnote reference and definition': 'Un mot[^n1] et un autre.\n\n[^n1]: Note de bas de page.\n',
    'author note with flags': 'Texte[^a1] ici.\n\n[^a1]: {author todo} Vérifier la chronologie.\n',
    'review comment': 'Il marchait {==lentement==}{>>trop vague<<} vers la porte.\n',
    'comment containing emphasis': 'Un {==passage *marqué*==}{>>à revoir<<} fin.\n',
    'front matter kept verbatim': '---\nid: 01JTEXT\ntype: text\nstatus: todo\n---\n\nCorps du texte.\n',
    'unknown front matter keys': '---\nid: x\ncustom_key: valeur inconnue\nlist:\n  - a\n  - b\n---\n\nCorps.\n',
  };

  for (const [name, source] of Object.entries(cases)) {
    it(`keeps ${name} identical`, () => {
      expect(roundTrip(source)).toBe(source);
    });
  }

  it('keeps an orphan note definition (tolerant reading)', () => {
    const source = 'Texte sans renvoi.\n\n[^z9]: Note orpheline.\n';
    expect(roundTrip(source)).toBe(source);
  });

  it('reorders definitions by first reference', () => {
    const source = 'A[^b] puis B[^a].\n\n[^a]: Deuxième.\n[^b]: Première.\n';
    expect(roundTrip(source)).toBe('A[^b] puis B[^a].\n\n[^b]: Première.\n[^a]: Deuxième.\n');
  });

  it('reads a file without front matter or trailing newline', () => {
    expect(parseFile('Juste du texte').frontMatter).toBeNull();
    expect(roundTrip('Juste du texte')).toBe('Juste du texte\n');
  });

  it('does not throw on a broken reference', () => {
    expect(() => roundTrip('Renvoi cassé[^nope] ici.\n')).not.toThrow();
  });
});

describe('document model', () => {
  it('parses the custom syntaxes into real nodes and marks, not plain text', () => {
    const editor = createEditor(
      undefined,
      'Voir [Marie](wyon:fiche/01J) et{==ceci==}{>>flou<<} puis[^n1].',
    );
    const json = JSON.stringify(editor.getJSON());
    expect(json).toContain('"type":"footnoteRef"');
    expect(json).toContain('"type":"wyonComment"');
    expect(json).toContain('"text":"flou"');
    expect(json).toContain('wyon:fiche/01J');
    expect(editor.getText()).not.toContain('{==');
    expect(editor.getText()).not.toContain('[^');
    editor.destroy();
  });
});
