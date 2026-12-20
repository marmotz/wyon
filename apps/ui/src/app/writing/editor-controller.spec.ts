import '../../testing/dom-polyfills';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FRENCH_PROFILE } from '../../testing/profiles';
import { EditorController } from './editor-controller';

let controller: EditorController;
let edits: number;

beforeEach(() => {
  const host = document.createElement('div');
  document.body.appendChild(host);
  edits = 0;
  controller = new EditorController({ element: host, profile: FRENCH_PROFILE, onEdit: () => edits++ });
});
afterEach(() => controller.destroy());

/** Selects the first occurrence of `text` in the document. */
function select(text: string): void {
  let found: { from: number; to: number } | null = null;
  controller.editor.state.doc.descendants((node, pos) => {
    const at = node.isText ? (node.text ?? '').indexOf(text) : -1;
    if (at >= 0 && !found) found = { from: pos + at, to: pos + at + text.length };
  });
  if (!found) throw new Error(`no ${text}`);
  controller.editor.commands.setTextSelection(found);
}

describe('EditorController: loading and saving', () => {
  it('loads a body without counting it as an edit, and saves it back identical', () => {
    const body = 'Un mot[^n1] et[^a1] fin.\n\n[^n1]: Une note.\n[^a1]: {author todo} À vérifier.\n';
    controller.load(body);
    expect(edits).toBe(0);
    expect(controller.notes()).toHaveLength(2);
    expect(controller.serialize()).toBe(body);
  });

  it('reports a typed change as an edit', () => {
    controller.load('Bonjour.');
    controller.editor.commands.insertContent(' Salut.');
    expect(edits).toBeGreaterThan(0);
    expect(controller.serialize()).toContain('Salut');
  });
});

describe('EditorController: the margin (D78)', () => {
  it('lists footnotes, author notes and comments by their place, numbered by sort', () => {
    controller.load('Un[^n1] deux[^a1] {==trois==}{>>flou<<} quatre[^n2].\n\n[^n1]: Un.\n[^a1]: {author todo} Deux.\n[^n2]: Quatre.\n');
    expect(controller.margin().map((m) => [m.kind, m.n, m.text])).toEqual([
      ['footnote', 1, 'Un.'],
      ['author', 1, 'Deux.'],
      ['comment', 1, 'flou'],
      ['footnote', 2, 'Quatre.'],
    ]);
    expect(controller.margin()[2]?.range).toBeDefined();
  });

  it('draws the icon class of each note by its sort', () => {
    controller.load('A[^n1] B[^a1] C[^r1].\n\n[^n1]: x\n[^a1]: {author} y\n[^r1]: {review done} z\n');
    const html = controller.editor.view.dom.innerHTML;
    expect(html).toContain('note-footnote');
    expect(html).toContain('note-author');
    expect(html).toContain('note-review');
    expect(html).toContain('note-done');
  });

  it('adds a footnote after the selection with a free id, and asks the margin for the focus', () => {
    controller.load('Un mot ici.\n\n[^n1]: Existe déjà.\n');
    select('mot');
    const id = controller.addNote('footnote');
    expect(id).toBe('n2');
    expect(controller.focusKey()).toBe('note:n2');
    expect(controller.serialize()).toBe('Un mot[^n2] ici.\n\n[^n2]: \n[^n1]: Existe déjà.\n');
    expect(edits).toBeGreaterThan(0);
  });

  it('adds an author note to do, edits its text, ticks it and turns it into a footnote', () => {
    controller.load('Texte ici.');
    controller.addNote('author');
    const [item] = controller.margin();
    expect(item).toMatchObject({ kind: 'author', done: false });
    controller.setNoteText(item!.id, 'Revoir la scène');
    controller.toggleNoteDone(item!.id);
    expect(controller.serialize()).toContain('{author done} Revoir la scène');
    controller.toggleNoteDone(item!.id);
    expect(controller.serialize()).toContain('{author todo} Revoir la scène');
    controller.setNoteKind(item!.id, 'footnote');
    expect(controller.margin()[0]?.kind).toBe('footnote');
    expect(controller.serialize()).toContain('[^n1]: {todo} Revoir la scène');
  });

  it('removes a note with its reference and definition', () => {
    controller.load('A[^n1] et B[^n2].\n\n[^n1]: Un.\n[^n2]: Deux.\n');
    controller.removeNote('n1');
    expect(controller.serialize()).toBe('A et B[^n2].\n\n[^n2]: Deux.\n');
    expect(controller.margin()).toHaveLength(1);
  });

  it('comments the selected passage, edits the comment and removes it', () => {
    controller.load('Il marchait lentement vers la porte.');
    expect(controller.addComment()).toBe(false);
    select('lentement');
    expect(controller.addComment()).toBe(true);
    const [comment] = controller.margin();
    expect(comment).toMatchObject({ kind: 'comment', text: '' });
    expect(controller.focusKey()).toBe(comment!.key);
    controller.setCommentText(comment!.range!, 'trop vague');
    expect(controller.serialize()).toBe('Il marchait {==lentement==}{>>trop vague<<} vers la porte.\n');
    controller.removeComment(controller.margin()[0]!.range!);
    expect(controller.serialize()).toBe('Il marchait lentement vers la porte.\n');
    expect(controller.margin()).toEqual([]);
  });

  it('shows reviewer comments beside their passage without touching the text', () => {
    controller.load('Il marchait lentement vers la porte.');
    controller.setReviewComments([
      { id: 'f1', author: 'Bob', anchor: 'lentement', text: 'trop vague', replies: [] },
      { id: 'f2', author: 'Bob', anchor: 'disparu', text: 'et ici ?', replies: [] },
    ]);
    const [lost, found] = controller.margin();
    expect(lost).toMatchObject({ kind: 'feedback', id: 'f2', pos: 0 });
    expect(lost!.range).toBeUndefined();
    expect(found).toMatchObject({ kind: 'feedback', id: 'f1', text: 'trop vague' });
    expect(controller.editor.state.doc.textBetween(found!.range!.from, found!.range!.to)).toBe('lentement');
    expect(controller.editor.view.dom.querySelector('span.commented')?.textContent).toBe('lentement');
    expect(controller.serialize()).toBe('Il marchait lentement vers la porte.\n');
    controller.setReviewComments([]);
    expect(controller.margin()).toEqual([]);
    expect(controller.editor.view.dom.querySelector('span.commented')).toBeNull();
  });

  it('reveals the place of a note in the text', () => {
    controller.load('Début[^n1] fin.\n\n[^n1]: Note.\n');
    controller.reveal(controller.margin()[0]!);
    expect(controller.editor.state.selection.from).toBe(controller.margin()[0]!.pos);
  });
});

describe('EditorController: links to sheets (D70)', () => {
  it('links the selection to a sheet, finds the link under the cursor and lists the linked sheets', () => {
    controller.load('Elle croisa Marie au marché.');
    select('Marie');
    expect(controller.selectedText()).toBe('Marie');
    expect(controller.linkSheet('01JMARIE')).toBe(true);
    expect(controller.serialize()).toBe('Elle croisa [Marie](wyon:fiche/01JMARIE) au marché.\n');
    select('Marie');
    controller.editor.commands.setTextSelection(controller.editor.state.selection.from + 2);
    expect(controller.linkAtCursor()).toBe('01JMARIE');
    expect(controller.linkedSheetIds()).toEqual(['01JMARIE']);
    controller.unlinkSheet();
    expect(controller.serialize()).toBe('Elle croisa Marie au marché.\n');
    expect(controller.linkedSheetIds()).toEqual([]);
  });

  it('writes the label of the sheet when nothing is selected, and does nothing without a label', () => {
    controller.load('Début. ');
    controller.editor.commands.focus('end');
    expect(controller.linkSheet('01J')).toBe(false);
    expect(controller.linkSheet('01J', 'Brindemer')).toBe(true);
    expect(controller.serialize()).toContain('[Brindemer](wyon:fiche/01J)');
  });
});

describe('EditorController: formatting', () => {
  it('makes a chapter title, a scene break and goes back to a paragraph', () => {
    controller.load('Un titre');
    controller.setHeading(1);
    expect(controller.serialize()).toBe('# Un titre\n');
    controller.setHeading(0);
    expect(controller.serialize()).toBe('Un titre\n');
    controller.editor.commands.focus('end');
    controller.sceneBreak();
    expect(controller.serialize()).toContain('---');
  });

  it('toggles italic and bold on the selection and undoes', () => {
    controller.load('Un mot ici.');
    select('mot');
    controller.toggleItalic();
    controller.toggleBold();
    expect(controller.serialize()).toContain('***mot***');
    controller.undo();
    controller.undo();
    expect(controller.serialize()).toBe('Un mot ici.\n');
    controller.redo();
    expect(controller.serialize()).toContain('*mot*');
  });
});

describe('EditorController: word count and writing aids', () => {
  it('counts prose and footnotes, not author notes, comments or markup', () => {
    controller.load('Un {==deux==}{>>trois quatre cinq<<} [six](wyon:fiche/x)[^n1][^a1].\n\n[^n1]: sept huit\n[^a1]: {author} neuf dix onze\n');
    expect(controller.words()).toBe(2 + 1 + 2);
  });

  it('finds close repetitions and marks them in the text', () => {
    controller.setLanguage('fr');
    controller.setAssist({ repetitions: true, weakWords: false, tips: false });
    controller.load('La route était longue. Sur la route, un chien. Une autre route.');
    expect(controller.analysis()?.repetitions[0]?.key).toBe('route');
    expect(controller.editor.view.dom.querySelectorAll('.hl-repeat')).toHaveLength(3);
    controller.setAssist({ repetitions: false, weakWords: false, tips: false });
    expect(controller.analysis()).toBeNull();
    expect(controller.editor.view.dom.querySelectorAll('.hl-repeat')).toHaveLength(0);
  });

  it('marks adverbs and fillers only when asked, and each aid can be off', () => {
    controller.setLanguage('fr');
    controller.setAssist({ repetitions: false, weakWords: true, tips: false });
    controller.load('Il marchait lentement, très fatigué.');
    const dom = controller.editor.view.dom;
    expect(dom.querySelectorAll('.hl-adverb')).toHaveLength(1);
    expect(dom.querySelectorAll('.hl-filler')).toHaveLength(1);
    expect(controller.analysis()?.repetitions).toEqual([]);
    expect(controller.analysis()?.tips).toEqual([]);
  });

  it('gives tips for a long text and moves to an occurrence', () => {
    controller.setAssist({ repetitions: true, weakWords: false, tips: true });
    const sentence = `${Array.from({ length: 30 }, (_, i) => `mot${i}`).join(' ')}.`;
    controller.load(Array.from({ length: 4 }, () => sentence).join(' '));
    expect(controller.analysis()?.tips.map((t) => t.id)).toContain('long-sentences');
    const range = controller.occurrenceRange(0, 4)!;
    controller.jumpTo(range.from, range.to);
    expect(controller.editor.state.selection.from).toBe(range.from);
  });

  it('keeps the highlights on the same words while the text is edited', () => {
    controller.setAssist({ repetitions: true, weakWords: false, tips: false });
    controller.load('La route longue. La route courte.');
    controller.editor.commands.insertContentAt(1, 'Début ');
    const marked = [...controller.editor.view.dom.querySelectorAll('.hl-repeat')].map((e) => e.textContent);
    expect(marked).toEqual(['route', 'route']);
  });

  it('debounces the refresh of the margin and of the counters while typing', () => {
    vi.useFakeTimers();
    try {
      controller.load('Un.');
      controller.editor.commands.insertContent(' Deux trois.');
      expect(controller.words()).toBe(1);
      vi.advanceTimersByTime(500);
      expect(controller.words()).toBe(3);
    } finally {
      vi.useRealTimers();
    }
  });
});
