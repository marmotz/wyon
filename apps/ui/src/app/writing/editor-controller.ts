import { signal } from '@angular/core';
import type { Editor } from '@tiptap/core';
import { analyseWriting, countWordsIn, isFootnote, type TypographyProfile, type WritingAnalysis } from '@wyon/core';
import { debounced } from '../core/util/debounce';
import { loadBody, proseOf, serializeBody } from './format/document';
import { createWyonEditor, setProfile, sheetHref } from './format/editor-factory';
import { decorationsKey, type DecorationMeta, type Highlight, type NoteView } from './format/extensions';
import { isDone, nextNoteId, noteKind, withDone, withKind, type Note, type NoteKind } from './format/note-syntax';
import { plainDoc } from './plain-text';

/** An open comment of a Word reviewer (Retours space), shown beside its passage. It is not part of the text. */
export interface ReviewComment {
  readonly id: string;
  readonly author: string;
  readonly anchor: string;
  readonly text: string;
  readonly replies: readonly { readonly author: string; readonly text: string }[];
}

/** One entry of the margin (D78): a note by its reference, a comment on a passage, or a reviewer's comment. */
export interface MarginItem {
  readonly key: string;
  readonly kind: NoteKind | 'comment' | 'feedback';
  /** Note id, or the position of the comment among the comments of the text. */
  readonly id: string;
  /** Number among the entries of the same sort. */
  readonly n: number;
  readonly text: string;
  readonly done: boolean;
  /** Document position of the reference or of the start of the passage, to place the entry at its height. */
  readonly pos: number;
  /** Passage of a comment; absent when a reviewer's passage is no longer in the text. */
  readonly range?: { readonly from: number; readonly to: number };
  readonly review?: ReviewComment;
}

export interface AssistFlags {
  readonly repetitions: boolean;
  readonly weakWords: boolean;
  readonly tips: boolean;
}

export interface EditorControllerOptions {
  readonly element?: HTMLElement;
  readonly profile?: TypographyProfile | null;
  /** Called after every edit made by the author (typing, notes, links...): the place to schedule saving. */
  readonly onEdit?: () => void;
}

const REFRESH_MS = 120;
const STATS_MS = 400;

/**
 * Everything about the editor of one text that is not Angular: the Tiptap instance, the notes kept next to the
 * document, the margin, the word count and the writing aids. The page only draws what its signals say.
 */
export class EditorController {
  readonly editor: Editor;
  readonly notes = signal<readonly Note[]>([]);
  readonly margin = signal<readonly MarginItem[]>([]);
  readonly words = signal(0);
  readonly analysis = signal<WritingAnalysis | null>(null);
  readonly hasSelection = signal(false);
  /** Formats in force at the cursor, for the toolbar. */
  readonly formats = signal({ bold: false, italic: false, heading: false }, { equal: (a, b) => a.bold === b.bold && a.italic === b.italic && a.heading === b.heading });
  /** Margin entry whose field should take the focus (set by "add a note"), cleared by the page once done. */
  readonly focusKey = signal<string | null>(null);

  private language = 'fr';
  private assist: AssistFlags = { repetitions: true, weakWords: false, tips: true };
  private readonly refreshSoon = debounced(() => this.refreshMargin(), REFRESH_MS);
  private readonly statsSoon = debounced(() => this.refreshStats(), STATS_MS);
  private destroyed = false;
  private reviews: readonly ReviewComment[] = [];

  constructor(private readonly options: EditorControllerOptions = {}) {
    this.editor = createWyonEditor({ ...(options.element ? { element: options.element } : {}), profile: options.profile ?? null });
    this.editor.on('update', () => {
      this.refreshSoon.call();
      this.statsSoon.call();
      this.options.onEdit?.();
    });
    this.editor.on('transaction', () =>
      this.formats.set({ bold: this.editor.isActive('bold'), italic: this.editor.isActive('italic'), heading: this.editor.isActive('heading', { level: 1 }) }),
    );
    this.editor.on('selectionUpdate', () => this.hasSelection.set(!this.editor.state.selection.empty));
  }

  // ---------- content ----------

  /** Puts the body of a text in the editor. Not an edit: nothing is saved because of it. */
  load(body: string): void {
    const { notes } = loadBody(this.editor, body);
    this.notes.set(notes);
    this.refreshMargin();
    this.refreshStats();
  }

  clear(): void {
    this.load('');
  }

  /** The body to save. */
  serialize(): string {
    return serializeBody(this.editor, this.notes());
  }

  prose(): string {
    return proseOf(this.editor);
  }

  setProfile(profile: TypographyProfile | null): void {
    setProfile(this.editor, profile);
  }

  setLanguage(language: string): void {
    if (language !== this.language) {
      this.language = language;
      this.statsSoon.call();
    }
  }

  setAssist(flags: AssistFlags): void {
    this.assist = flags;
    this.refreshStats();
  }

  focus(): void {
    this.editor.commands.focus();
  }

  destroy(): void {
    this.destroyed = true;
    this.refreshSoon.cancel();
    this.statsSoon.cancel();
    this.editor.destroy();
  }

  /** Replaces the reviewer comments shown in the margin. Not an edit. */
  setReviewComments(reviews: readonly ReviewComment[]): void {
    this.reviews = reviews;
    this.refreshMargin();
  }

  // ---------- formatting ----------

  toggleBold(): void {
    this.editor.chain().focus().toggleBold().run();
  }

  toggleItalic(): void {
    this.editor.chain().focus().toggleItalic().run();
  }

  /** Chapter title (level 1 to 3), or `0` for an ordinary paragraph. */
  setHeading(level: 0 | 1 | 2 | 3): void {
    const chain = this.editor.chain().focus();
    if (level === 0) chain.setParagraph().run();
    else chain.toggleHeading({ level }).run();
  }

  sceneBreak(): void {
    this.editor.chain().focus().setHorizontalRule().run();
  }

  undo(): void {
    this.editor.chain().focus().undo().run();
  }

  redo(): void {
    this.editor.chain().focus().redo().run();
  }

  // ---------- selection, links to sheets ----------

  selectedText(): string {
    const { from, to } = this.editor.state.selection;
    return this.editor.state.doc.textBetween(from, to, ' ');
  }

  /** Sheet id of the link under the cursor, if any. */
  linkAtCursor(): string | null {
    const href = this.editor.getAttributes('link')['href'] as string | undefined;
    return href?.startsWith('wyon:fiche/') ? decodeURIComponent(href.slice('wyon:fiche/'.length)) : null;
  }

  /** Links the selection to a sheet (D70). Without a selection, writes `label` as the linked text. */
  linkSheet(sheetId: string, label?: string): boolean {
    const { empty } = this.editor.state.selection;
    if (empty) {
      if (!label) return false;
      return this.editor
        .chain()
        .focus()
        .insertContent({ type: 'text', text: label, marks: [{ type: 'link', attrs: { href: sheetHref(sheetId) } }] })
        .run();
    }
    return this.editor.chain().focus().extendMarkRange('link').setLink({ href: sheetHref(sheetId) }).run();
  }

  unlinkSheet(): boolean {
    return this.editor.chain().focus().extendMarkRange('link').unsetLink().run();
  }

  /** Sheet ids that the text links to. */
  linkedSheetIds(): string[] {
    const ids = new Set<string>();
    this.editor.state.doc.descendants((node) => {
      for (const mark of node.marks) {
        const href = mark.type.name === 'link' ? (mark.attrs['href'] as string) : '';
        if (href.startsWith('wyon:fiche/')) ids.add(decodeURIComponent(href.slice('wyon:fiche/'.length)));
      }
    });
    return [...ids];
  }

  // ---------- notes and comments (annotations.md) ----------

  /** Adds a footnote or an author note after the selection and asks the margin to take the focus. Returns its id. */
  addNote(kind: 'footnote' | 'author'): string {
    const taken = new Set(this.notes().map((n) => n.id));
    this.editor.state.doc.descendants((node) => {
      if (node.type.name === 'footnoteRef') taken.add(node.attrs['id'] as string);
    });
    const id = nextNoteId(taken);
    const note: Note = { id, flags: kind === 'footnote' ? [] : ['author', 'todo'], text: '' };
    this.notes.update((list) => [...list, note]);
    // No `focus()` here: the margin field takes the focus next, and a late focus of the editor would take it back.
    this.editor.chain().insertContentAt(this.editor.state.selection.to, { type: 'footnoteRef', attrs: { id } }).run();
    this.refreshMargin();
    this.focusKey.set(`note:${id}`);
    return id;
  }

  /** Comments the selected passage. Needs a selection: returns false otherwise. */
  addComment(): boolean {
    if (this.editor.state.selection.empty) return false;
    if (!this.editor.chain().setMark('wyonComment', { text: '' }).run()) return false;
    this.refreshMargin();
    const index = this.margin().filter((m) => m.kind === 'comment' && m.range && m.range.from <= this.editor.state.selection.from && m.range.to >= this.editor.state.selection.to)[0];
    this.focusKey.set(index ? index.key : null);
    return true;
  }

  setNoteText(id: string, text: string): void {
    this.updateNote(id, (n) => ({ ...n, text }));
  }

  toggleNoteDone(id: string): void {
    this.updateNote(id, (n) => ({ ...n, flags: withDone(n.flags, !isDone(n)) }));
  }

  setNoteKind(id: string, kind: NoteKind): void {
    this.updateNote(id, (n) => ({ ...n, flags: withKind(n.flags, kind) }));
    this.refreshMargin();
  }

  /** Removes a note: its references in the text and its definition. */
  removeNote(id: string): void {
    const ranges: { from: number; to: number }[] = [];
    this.editor.state.doc.descendants((node, pos) => {
      if (node.type.name === 'footnoteRef' && node.attrs['id'] === id) ranges.push({ from: pos, to: pos + node.nodeSize });
    });
    const tr = this.editor.state.tr;
    for (const range of ranges.reverse()) tr.delete(range.from, range.to);
    this.notes.update((list) => list.filter((n) => n.id !== id));
    if (tr.docChanged) this.editor.view.dispatch(tr);
    else this.options.onEdit?.();
    this.refreshMargin();
  }

  setCommentText(range: { from: number; to: number }, text: string): void {
    const type = this.editor.schema.marks['wyonComment'];
    if (!type) return;
    const tr = this.editor.state.tr.removeMark(range.from, range.to, type).addMark(range.from, range.to, type.create({ text }));
    this.editor.view.dispatch(tr);
    this.refreshMargin();
  }

  removeComment(range: { from: number; to: number }): void {
    const type = this.editor.schema.marks['wyonComment'];
    if (!type) return;
    this.editor.view.dispatch(this.editor.state.tr.removeMark(range.from, range.to, type));
    this.refreshMargin();
  }

  /** Puts the cursor on a margin entry's place in the text. */
  reveal(item: MarginItem): void {
    const range = item.range ?? { from: item.pos, to: item.pos };
    this.jumpTo(range.from, range.to);
  }

  jumpTo(from: number, to: number = from): void {
    this.editor.chain().focus().setTextSelection({ from, to }).scrollIntoView().run();
  }

  private updateNote(id: string, change: (note: Note) => Note): void {
    this.notes.update((list) => list.map((n) => (n.id === id ? change(n) : n)));
    this.refreshMargin();
    this.options.onEdit?.();
  }

  // ---------- margin ----------

  /** Rebuilds the margin entries from the document and the notes, and redraws the note icons. */
  refreshMargin(): void {
    if (this.destroyed) return;
    this.refreshSoon.cancel();
    const byId = new Map(this.notes().map((n) => [n.id, n]));
    const counters: Record<NoteKind | 'comment' | 'feedback', number> = { footnote: 0, author: 0, review: 0, comment: 0, feedback: 0 };
    const seen = new Set<string>();
    const items: MarginItem[] = [];
    let comment: { text: string; from: number; to: number } | null = null;
    const flush = (): void => {
      if (!comment) return;
      const n = ++counters.comment;
      items.push({ key: `comment:${n - 1}`, kind: 'comment', id: String(n - 1), n, text: comment.text, done: false, pos: comment.from, range: { from: comment.from, to: comment.to } });
      comment = null;
    };
    this.editor.state.doc.descendants((node, pos) => {
      if (node.isTextblock) flush();
      if (node.type.name === 'footnoteRef') {
        const id = node.attrs['id'] as string;
        const note = byId.get(id);
        if (note && !seen.has(id)) {
          seen.add(id);
          const kind = noteKind(note);
          items.push({ key: `note:${id}`, kind, id, n: ++counters[kind], text: note.text, done: isDone(note), pos });
        }
        return false;
      }
      const mark = node.isText ? node.marks.find((m) => m.type.name === 'wyonComment') : undefined;
      if (node.isText && mark) {
        const text = mark.attrs['text'] as string;
        if (comment && comment.text === text && comment.to === pos) comment.to = pos + node.nodeSize;
        else {
          flush();
          comment = { text, from: pos, to: pos + node.nodeSize };
        }
      } else if (node.isText) {
        flush();
      }
      return true;
    });
    flush();
    const passages: { from: number; to: number }[] = [];
    const plain = this.reviews.length > 0 ? plainDoc(this.editor.state.doc) : null;
    for (const review of this.reviews) {
      // a passage that was rewritten since the review stays listed, at the top of the text
      const at = review.anchor === '' ? -1 : (plain?.text.indexOf(review.anchor) ?? -1);
      const range = at < 0 ? null : plain!.rangeOf(at, at + review.anchor.length);
      if (range) passages.push(range);
      items.push({ key: `feedback:${review.id}`, kind: 'feedback', id: review.id, n: ++counters.feedback, text: review.text, done: false, pos: range?.from ?? 0, ...(range ? { range } : {}), review });
    }
    this.margin.set(items.sort((a, b) => a.pos - b.pos));
    const views = new Map<string, NoteView>(this.notes().map((n) => [n.id, { kind: noteKind(n), done: isDone(n), text: n.text }]));
    this.dispatchMeta({ notes: views, passages });
  }

  // ---------- word count and writing aids ----------

  /** Counts the words (prose and footnotes, as the progress counts them) and runs the aids that are on. */
  refreshStats(): void {
    if (this.destroyed) return;
    this.statsSoon.cancel();
    const plain = plainDoc(this.editor.state.doc);
    const footnoteWords = this.notes()
      .filter((n) => isFootnote(n))
      .reduce((sum, n) => sum + countWordsIn(n.text), 0);
    this.words.set(countWordsIn(plain.text) + footnoteWords);
    const { repetitions, weakWords, tips } = this.assist;
    if (!repetitions && !weakWords && !tips) {
      this.analysis.set(null);
      this.dispatchMeta({ highlights: [] });
      return;
    }
    const result = analyseWriting(plain.text, { language: this.language });
    this.analysis.set({
      ...result,
      repetitions: repetitions ? result.repetitions : [],
      weakWords: weakWords ? result.weakWords : [],
      tips: tips ? result.tips : [],
    });
    const highlights: Highlight[] = [];
    const add = (start: number, end: number, cls: string): void => {
      const range = plain.rangeOf(start, end);
      if (range) highlights.push({ ...range, cls });
    };
    if (repetitions) for (const rep of result.repetitions) for (const o of rep.occurrences) add(o.start, o.end, 'hl-repeat');
    if (weakWords) for (const w of result.weakWords) add(w.start, w.end, w.kind === 'adverb' ? 'hl-adverb' : 'hl-filler');
    this.dispatchMeta({ highlights });
  }

  /** Document range of the n-th occurrence of a repeated word, to jump to it. */
  occurrenceRange(start: number, end: number): { from: number; to: number } | null {
    return plainDoc(this.editor.state.doc).rangeOf(start, end);
  }

  private dispatchMeta(meta: DecorationMeta): void {
    const { view, state } = this.editor;
    if (!view) return;
    view.dispatch(state.tr.setMeta(decorationsKey, meta).setMeta('addToHistory', false));
  }
}
