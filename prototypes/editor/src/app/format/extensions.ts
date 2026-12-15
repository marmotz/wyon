import { Mark, Node, mergeAttributes } from '@tiptap/core';
import Typography from '@tiptap/extension-typography';

/** Inline reference to a note: `[^id]`. The note text lives in the note list, not in the document. */
export const FootnoteRef = Node.create({
  name: 'footnoteRef',
  group: 'inline',
  inline: true,
  atom: true,

  addAttributes() {
    return { id: { default: '' } };
  },
  parseHTML() {
    return [{ tag: 'sup[data-note-id]', getAttrs: (el) => ({ id: (el as HTMLElement).dataset['noteId'] ?? '' }) }];
  },
  renderHTML({ node, HTMLAttributes }) {
    return ['sup', mergeAttributes(HTMLAttributes, { 'data-note-id': node.attrs['id'], class: 'note-ref' }), node.attrs['id']];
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

/** Review comment on a passage, CriticMarkup style: `{==passage==}{>>comment<<}`. */
export const CommentMark = Mark.create({
  name: 'wyonComment',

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
      return m ? { type: 'wyonComment', raw: m[0], comment: m[2], tokens: lexer.inlineTokens(m[1]) } : undefined;
    },
  },
  parseMarkdown: (token, helpers) =>
    helpers.applyMark('wyonComment', helpers.parseInline(token.tokens ?? []), { text: token['comment'] }),
  renderMarkdown: (node, helpers) =>
    `{==${helpers.renderChildren(node.content ?? [])}==}{>>${node.attrs?.['text'] ?? ''}<<}`,
});

const NBSP = ' ';

/** French typography while typing: guillemets with non-breaking spaces, apostrophe, ellipsis, dash. */
export const FrenchTypography = Typography.configure({
  openDoubleQuote: `«${NBSP}`,
  closeDoubleQuote: `${NBSP}»`,
  openSingleQuote: '‘',
  closeSingleQuote: '’',
  emDash: '—',
  ellipsis: '…',
});
