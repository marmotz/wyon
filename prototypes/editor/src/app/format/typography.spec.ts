import { Editor } from '@tiptap/core';
import { createEditor } from './editor-factory';

/** Types text char by char through ProseMirror's text input handlers so input rules fire. */
function type(editor: Editor, text: string): void {
  for (const ch of text) {
    const { from, to } = editor.state.selection;
    const handled = editor.view.someProp('handleTextInput', (f) => f(editor.view, from, to, ch, () => editor.state.tr.insertText(ch, from, to)));
    if (!handled) {
      editor.view.dispatch(editor.state.tr.insertText(ch, from, to));
    }
  }
}

describe('French typography while typing', () => {
  let editor: Editor;
  beforeEach(() => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    editor = createEditor(host, '');
    editor.commands.focus('end');
  });
  afterEach(() => editor.destroy());

  it('turns straight double quotes into guillemets with non-breaking spaces', () => {
    type(editor, 'Il dit "Viens" puis');
    expect(editor.getText()).toBe('Il dit « Viens » puis');
  });

  it('turns an apostrophe into a typographic apostrophe', () => {
    type(editor, "l'ami");
    expect(editor.getText()).toBe('l’ami');
  });

  it('turns three dots into an ellipsis and a double dash into an em dash', () => {
    type(editor, 'Alors...');
    type(editor, ' --');
    expect(editor.getText()).toBe('Alors… —');
  });
});
