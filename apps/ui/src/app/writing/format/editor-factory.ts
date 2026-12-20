import { Editor } from '@tiptap/core';
import { Markdown } from '@tiptap/markdown';
import StarterKit from '@tiptap/starter-kit';
import type { TypographyProfile } from '@wyon/core';
import { CommentMark, FootnoteRef, ProfileTypography, WyonDecorations } from './extensions';

/** Scheme of the links to a sheet: `[Marie](wyon:fiche/ID)` (T15). */
export const SHEET_LINK_PREFIX = 'wyon:fiche/';

export const sheetHref = (id: string): string => `${SHEET_LINK_PREFIX}${id}`;

/** Sheet id of a link target, or null when it points elsewhere. */
export function sheetIdOfHref(href: string | null | undefined): string | null {
  return href?.startsWith(SHEET_LINK_PREFIX) ? decodeURIComponent(href.slice(SHEET_LINK_PREFIX.length)) || null : null;
}

export interface WyonEditorOptions {
  readonly element?: HTMLElement;
  /** Markdown of the prose (without the note definitions). */
  readonly content?: string;
  readonly profile?: TypographyProfile | null;
}

/**
 * The editor of a text. Only what a manuscript needs (writing.md): paragraphs, chapter titles, scene breaks, italic and
 * bold, links to sheets, note references and commented passages. Lists, quotes, code and line breaks are left out:
 * the file keeps one paragraph per line (T40).
 */
export function createWyonEditor(options: WyonEditorOptions = {}): Editor {
  const editor = new Editor({
    // ngx-tiptap needs an element, even a detached one, to attach the view.
    element: options.element ?? document.createElement('div'),
    extensions: [
      StarterKit.configure({
        blockquote: false,
        bulletList: false,
        orderedList: false,
        listItem: false,
        listKeymap: false,
        code: false,
        codeBlock: false,
        strike: false,
        underline: false,
        hardBreak: false,
        trailingNode: false,
        heading: { levels: [1, 2, 3] },
        link: { openOnClick: false, autolink: false, linkOnPaste: false, protocols: ['wyon'], HTMLAttributes: { class: 'sheet-link', target: null, rel: null } },
      }),
      Markdown,
      FootnoteRef,
      CommentMark,
      WyonDecorations,
      ProfileTypography,
    ],
    content: options.content ?? '',
    contentType: 'markdown',
  });
  setProfile(editor, options.profile ?? null);
  return editor;
}

export function setProfile(editor: Editor, profile: TypographyProfile | null): void {
  (editor.storage as unknown as Record<string, { profile: TypographyProfile | null }>)['profileTypography']!.profile = profile;
  // an empty transaction: the marks that depend on the profile are drawn again
  editor.view.dispatch(editor.state.tr);
}
