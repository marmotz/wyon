import type { Editor } from '@tiptap/core';
import { joinProse, splitProse, type Note } from './note-syntax';

export interface LoadedDocument {
  readonly prose: string;
  readonly notes: readonly Note[];
}

/** Loads the body of a text into the editor. Does not count as an edit (nothing is saved because of it). */
export function loadBody(editor: Editor, body: string): LoadedDocument {
  const { prose, notes } = splitProse(body);
  editor.commands.setContent(prose, { contentType: 'markdown', emitUpdate: false });
  return { prose, notes };
}

/** Markdown of the prose in the editor, without the trailing blank lines. */
export function proseOf(editor: Editor): string {
  return editor.getMarkdown().replace(/\n+$/, '');
}

/** The body to save: prose, then the note definitions in order of first reference (T40). */
export function serializeBody(editor: Editor, notes: readonly Note[]): string {
  return joinProse(proseOf(editor), notes);
}
