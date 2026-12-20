import { Extension, Mark, Node, mergeAttributes } from '@tiptap/core';
import { Plugin, PluginKey, type EditorState } from '@tiptap/pm/state';
import { ReplaceStep } from '@tiptap/pm/transform';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { SPACE_CHARS, applyTextRules, type TypographyProfile } from '@wyon/core';
import type { NoteKind } from './note-syntax';

/** Inline reference to a note: `[^id]`. The note itself lives in the note list, not in the document (T15). */
export const FootnoteRef = Node.create({
  name: 'footnoteRef',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,

  addAttributes() {
    return { id: { default: '' } };
  },
  parseHTML() {
    return [{ tag: 'sup[data-note-id]', getAttrs: (el) => ({ id: (el as HTMLElement).dataset['noteId'] ?? '' }) }];
  },
  renderHTML({ node, HTMLAttributes }) {
    return ['sup', mergeAttributes(HTMLAttributes, { 'data-note-id': node.attrs['id'], class: 'note-ref' })];
  },

  markdownTokenizer: {
    name: 'footnoteRef',
    level: 'inline',
    start: (src: string) => src.indexOf('[^'),
    tokenize: (src: string) => {
      const m = /^\[\^([\w-]+)\](?!:)/.exec(src);
      return m ? { type: 'footnoteRef', raw: m[0], noteId: m[1] } : undefined;
    },
  },
  parseMarkdown: (token) => ({ type: 'footnoteRef', attrs: { id: token['noteId'] } }),
  renderMarkdown: (node) => `[^${node.attrs?.['id'] ?? ''}]`,
});

/** Comment on a passage (reviewer or author), CriticMarkup style: `{==passage==}{>>comment<<}`. */
export const CommentMark = Mark.create({
  name: 'wyonComment',
  inclusive: false,

  addAttributes() {
    return { text: { default: '' } };
  },
  parseHTML() {
    return [{ tag: 'mark[data-comment]', getAttrs: (el) => ({ text: (el as HTMLElement).dataset['comment'] ?? '' }) }];
  },
  renderHTML({ mark, HTMLAttributes }) {
    return ['mark', mergeAttributes(HTMLAttributes, { 'data-comment': mark.attrs['text'], class: 'commented' }), 0];
  },

  markdownTokenizer: {
    name: 'wyonComment',
    level: 'inline',
    start: (src: string) => src.indexOf('{=='),
    tokenize: (src: string, _tokens, lexer) => {
      const m = /^\{==([\s\S]+?)==\}\{>>([\s\S]*?)<<\}/.exec(src);
      return m ? { type: 'wyonComment', raw: m[0], comment: m[2], tokens: lexer.inlineTokens(m[1]!) } : undefined;
    },
  },
  parseMarkdown: (token, helpers) => helpers.applyMark('wyonComment', helpers.parseInline(token.tokens ?? []), { text: token['comment'] }),
  renderMarkdown: (node, helpers) => `{==${helpers.renderChildren(node.content ?? [])}==}{>>${node.attrs?.['text'] ?? ''}<<}`,
});

// ---------- decorations: note icons and highlights of the writing aids ----------

export interface NoteView {
  readonly kind: NoteKind;
  readonly done: boolean;
  readonly text: string;
}

export interface Highlight {
  readonly from: number;
  readonly to: number;
  /** CSS class: `hl-repeat`, `hl-adverb`, `hl-filler`... */
  readonly cls: string;
}

interface DecorationState {
  readonly notes: ReadonlyMap<string, NoteView>;
  readonly kinds: DecorationSet;
  readonly highlights: DecorationSet;
  /** Passages commented by a reviewer. */
  readonly passages: DecorationSet;
}

export const decorationsKey = new PluginKey<DecorationState>('wyon-decorations');

export interface DecorationMeta {
  readonly notes?: ReadonlyMap<string, NoteView>;
  readonly highlights?: readonly Highlight[];
  readonly passages?: readonly { readonly from: number; readonly to: number }[];
}

function noteDecorations(doc: import('@tiptap/pm/model').Node, notes: ReadonlyMap<string, NoteView>): DecorationSet {
  const counters: Record<NoteKind, number> = { footnote: 0, author: 0, review: 0 };
  const seen = new Map<string, number>();
  const decorations: Decoration[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name !== 'footnoteRef') return;
    const id = node.attrs['id'] as string;
    const note = notes.get(id);
    const kind = note?.kind ?? 'footnote';
    let n = seen.get(id);
    if (n === undefined) {
      n = ++counters[kind];
      seen.set(id, n);
    }
    decorations.push(
      Decoration.node(pos, pos + node.nodeSize, {
        class: `note-ref note-${kind}${note?.done ? ' note-done' : ''}${note ? '' : ' note-missing'}`,
        'data-n': String(n),
        ...(note ? { title: note.text } : {}),
      }),
    );
  });
  return DecorationSet.create(doc, decorations);
}

/**
 * Draws what is not in the document: the icon of each note by its sort (D78) and the marks of the writing aids.
 * Driven by transactions carrying {@link DecorationMeta}; highlights follow the text while it is edited.
 */
export const WyonDecorations = Extension.create({
  name: 'wyonDecorations',

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: decorationsKey,
        state: {
          init: (_config, state): DecorationState => ({ notes: new Map(), kinds: noteDecorations(state.doc, new Map()), highlights: DecorationSet.empty, passages: DecorationSet.empty }),
          apply(tr, value): DecorationState {
            const meta = tr.getMeta(decorationsKey) as DecorationMeta | undefined;
            const notes = meta?.notes ?? value.notes;
            const kinds = tr.docChanged || meta?.notes ? noteDecorations(tr.doc, notes) : value.kinds;
            let highlights = tr.docChanged ? value.highlights.map(tr.mapping, tr.doc) : value.highlights;
            if (meta?.highlights) {
              const size = tr.doc.content.size;
              highlights = DecorationSet.create(
                tr.doc,
                meta.highlights.filter((h) => h.from < h.to && h.to <= size).map((h) => Decoration.inline(h.from, h.to, { class: h.cls })),
              );
            }
            let passages = tr.docChanged ? value.passages.map(tr.mapping, tr.doc) : value.passages;
            if (meta?.passages) {
              passages = DecorationSet.create(
                tr.doc,
                meta.passages.map((p) => Decoration.inline(p.from, p.to, { class: 'commented' })),
              );
            }
            return { notes, kinds, highlights, passages };
          },
        },
        props: {
          decorations(state) {
            const value = decorationsKey.getState(state);
            if (!value) return null;
            return value.kinds.add(state.doc, [...value.highlights.find(), ...value.passages.find()]);
          },
        },
      }),
    ];
  },
});

// ---------- typography while typing ----------

const SMALL_CHANGE = 6;

/** Placeholder for an inline atom: a note reference, which the typography rules leave alone. */
const atomText = (id: string): string => `[^${id}]`;

interface BlockText {
  readonly text: string;
  /** Document position before each character of `text`; the last entry is the end of the block. */
  readonly positions: readonly number[];
  /** True for characters that stand for an atom: they must not be replaced. */
  readonly atom: readonly boolean[];
}

function blockText(block: import('@tiptap/pm/model').Node, start: number): BlockText {
  let text = '';
  const positions: number[] = [];
  const atom: boolean[] = [];
  block.forEach((child, offset) => {
    const at = start + offset;
    if (child.isText) {
      const value = child.text ?? '';
      for (let i = 0; i < value.length; i++) {
        positions.push(at + i);
        atom.push(false);
      }
      text += value;
    } else {
      const value = atomText(String(child.attrs['id'] ?? ''));
      for (let i = 0; i < value.length; i++) {
        positions.push(at);
        atom.push(true);
      }
      text += value;
    }
  });
  positions.push(start + block.content.size);
  return { text, positions, atom };
}

/** The paragraph holding a caret set at its end, when its text is a dialogue line; with the dash and its space. */
function dialogueLine(state: EditorState, profile: TypographyProfile | null): { node: import('@tiptap/pm/model').Node; start: number; prefix: string; bare: boolean } | null {
  const dash = profile?.text.dialogueDash;
  const { $head, empty } = state.selection;
  const node = $head.parent;
  if (!dash || !empty || node.type.name !== 'paragraph' || $head.parentOffset !== node.content.size) return null;
  if ($head.node(-1).type.name === 'listItem' || !node.textContent.startsWith(dash.char)) return null;
  // nothing but the dash: no words, and no note reference either
  const bare = node.textContent.trim() === dash.char && node.textContent.length === node.content.size;
  return { node, start: $head.start(), prefix: dash.char + SPACE_CHARS[dash.spaceAfter], bare };
}

/**
 * Applies the typography profile to the paragraph being typed (T14, T33): guillemets with their spaces, apostrophe,
 * ellipsis, dialogue dash, space before high punctuation, all from the profile of the project. Only a small change
 * made by typing is converted; a pasted block is left alone and the "reapply the profile" command takes care of it.
 * The conversion joins the typing in the undo history.
 */
export const ProfileTypography = Extension.create<object, { profile: TypographyProfile | null }>({
  name: 'profileTypography',

  addStorage() {
    return { profile: null };
  },

  /**
   * A new line after a line of dialogue starts with the dialogue dash. Enter on a line holding only the dash ends
   * the dialogue instead, and one Backspace removes the dash with its space.
   */
  addKeyboardShortcuts() {
    const removeBareDash = (): boolean => {
      const line = dialogueLine(this.editor.state, this.storage.profile);
      if (!line?.bare) return false;
      return this.editor.commands.deleteRange({ from: line.start, to: line.start + line.node.content.size });
    };
    return {
      Enter: () => {
        if (removeBareDash()) return true;
        const line = dialogueLine(this.editor.state, this.storage.profile);
        if (!line) return false;
        return this.editor
          .chain()
          .splitBlock()
          .command(({ tr }) => {
            tr.insertText(line.prefix).setMeta('wyon-no-typography', true);
            return true;
          })
          .scrollIntoView()
          .run();
      },
      Backspace: removeBareDash,
    };
  },

  addProseMirrorPlugins() {
    const storage = this.storage;
    return [
      new Plugin({
        key: new PluginKey('wyon-profile-typography'),
        props: {
          // marks the lines of dialogue: they are indented even where a first paragraph is not
          decorations(state) {
            const char = storage.profile?.text.dialogueDash?.char;
            if (!char) return null;
            const marks: Decoration[] = [];
            state.doc.forEach((node, offset) => {
              if (node.type.name === 'paragraph' && node.textContent.startsWith(char)) {
                marks.push(Decoration.node(offset, offset + node.nodeSize, { class: 'dialogue' }));
              }
            });
            return DecorationSet.create(state.doc, marks);
          },
        },
        appendTransaction(transactions, _oldState, newState) {
          const profile = storage.profile;
          if (!profile || !transactions.some((tr) => tr.docChanged)) return null;
          if (transactions.some((tr) => tr.getMeta('history$') || tr.getMeta('paste') || tr.getMeta('uiEvent') === 'paste' || tr.getMeta('wyon-no-typography'))) {
            return null;
          }
          let inserted = 0;
          for (const tr of transactions) {
            for (const step of tr.steps) {
              if (!(step instanceof ReplaceStep)) return null;
              inserted += (step as unknown as { slice: { size: number } }).slice.size;
            }
          }
          if (inserted < 1 || inserted > 2) return null;
          const { $head, empty } = newState.selection;
          if (!empty || !$head.parent.isTextblock || $head.parent.type.name === 'codeBlock') return null;

          const block = blockText($head.parent, $head.start());
          const converted = applyTextRules(block.text, profile);
          if (converted === block.text) return null;
          let prefix = 0;
          const max = Math.min(block.text.length, converted.length);
          while (prefix < max && block.text[prefix] === converted[prefix]) prefix++;
          let suffix = 0;
          while (suffix < max - prefix && block.text[block.text.length - 1 - suffix] === converted[converted.length - 1 - suffix]) suffix++;
          const oldEnd = block.text.length - suffix;
          const replacement = converted.slice(prefix, converted.length - suffix);
          if (oldEnd - prefix > SMALL_CHANGE || replacement.length > SMALL_CHANGE) return null;
          for (let i = prefix; i < oldEnd; i++) {
            if (block.atom[i]) return null;
          }
          const from = block.positions[prefix]!;
          const to = oldEnd > prefix ? block.positions[oldEnd - 1]! + 1 : from;
          return newState.tr.insertText(replacement, from, to);
        },
      }),
    ];
  },
});
