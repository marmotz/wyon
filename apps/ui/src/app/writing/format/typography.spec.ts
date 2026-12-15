import type { Editor } from '@tiptap/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FRENCH_PROFILE } from '../../../testing/profiles';
import { createWyonEditor, setProfile } from './editor-factory';

/** Types text char by char through ProseMirror's text input handlers, as a keyboard does. */
function type(editor: Editor, text: string): void {
  for (const ch of text) {
    const { from, to } = editor.state.selection;
    const handled = editor.view.someProp('handleTextInput', (f) => f(editor.view, from, to, ch, () => editor.state.tr.insertText(ch, from, to)));
    if (!handled) {
      editor.view.dispatch(editor.state.tr.insertText(ch, from, to));
    }
  }
}

describe('typography profile while typing (T14, T33)', () => {
  let editor: Editor;
  beforeEach(() => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    editor = createWyonEditor({ element: host, profile: FRENCH_PROFILE });
    editor.commands.focus('end');
  });
  afterEach(() => editor.destroy());

  it('turns straight double quotes into guillemets with non-breaking spaces', () => {
    type(editor, 'Il dit "Viens" puis');
    expect(editor.getText()).toBe('Il dit «\u00a0Viens\u00a0» puis');
  });

  it('turns an apostrophe into a typographic apostrophe', () => {
    type(editor, "l'ami");
    expect(editor.getText()).toBe('l’ami');
  });

  it('turns three dots into an ellipsis', () => {
    type(editor, 'Alors...');
    expect(editor.getText()).toBe('Alors…');
  });

  it('puts a non-breaking space before high punctuation', () => {
    type(editor, 'Où vas-tu?');
    expect(editor.getText()).toBe('Où vas-tu\u00a0?');
  });

  it('turns a double dash at the start of a line into the dialogue dash', () => {
    type(editor, '-- Bonjour');
    expect(editor.getText()).toBe('—\u00a0Bonjour');
  });

  it('does nothing without a profile', () => {
    setProfile(editor, null);
    type(editor, 'Il dit "Viens"...');
    expect(editor.getText()).toBe('Il dit "Viens"...');
  });

  it('follows a profile change at once', () => {
    setProfile(editor, { ...FRENCH_PROFILE, text: { ...FRENCH_PROFILE.text, quotes: { open: '“', close: '”' }, spaceInsideQuotes: 'none' } });
    type(editor, 'Il dit "Viens"');
    expect(editor.getText()).toBe('Il dit “Viens”');
  });

  it('leaves a pasted block alone (the reapply command takes care of it)', () => {
    editor.commands.insertContent('Il dit "Viens"...');
    expect(editor.getText()).toBe('Il dit "Viens"...');
  });

  it('keeps formatting and a note reference while converting', () => {
    editor.commands.setContent('Un *mot*[^n1] ici', { contentType: 'markdown', emitUpdate: false });
    editor.commands.focus('end');
    type(editor, " d'abord");
    expect(editor.getHTML()).toContain('<em>mot</em>');
    expect(editor.getHTML()).toContain('data-note-id="n1"');
    expect(editor.getText()).toContain('d’abord');
  });

  it('undoes the conversion together with the typing', () => {
    type(editor, 'Alors.');
    type(editor, '..');
    expect(editor.getText()).toBe('Alors…');
    editor.commands.undo();
    expect(editor.getText()).not.toBe('Alors…');
  });
});
