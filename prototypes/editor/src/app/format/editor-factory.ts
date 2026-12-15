import { Editor } from '@tiptap/core';
import { Markdown } from '@tiptap/markdown';
import StarterKit from '@tiptap/starter-kit';
import { CommentMark, FootnoteRef, FrenchTypography } from './extensions';

/** Sheet links are ordinary Markdown links with a `wyon:` scheme: `[Marie](wyon:fiche/ID)`. */
export function createEditor(element?: HTMLElement, content = ''): Editor {
  return new Editor({
    element,
    extensions: [
      StarterKit.configure({ link: { openOnClick: false, protocols: ['wyon'] } }),
      Markdown,
      FootnoteRef,
      CommentMark,
      FrenchTypography,
    ],
    content,
    contentType: 'markdown',
  });
}
