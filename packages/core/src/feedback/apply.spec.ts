import { describe, expect, it } from 'vitest';
import { applyChange } from './apply';

const BODY = [
  'Marie walked along the harbour at dawn, [^n1]counting the boats.',
  'The fog lifted slowly and the old lighthouse appeared above the roofs.',
  'The old lighthouse was quiet.',
  '',
  '[^n1]: The old harbour was rebuilt in 1953.',
  '',
].join('\n');

describe('applyChange', () => {
  it('replaces a passage found by its context', () => {
    const r = applyChange(BODY, { prefix: 'the fog lifted slowly and the '.slice(0, 0) + 'slowly and the ', before: 'old lighthouse' }, 'ancient lighthouse');
    expect(r).toEqual({ body: BODY.replace('and the old lighthouse appeared', 'and the ancient lighthouse appeared') });
  });

  it('never touches the footnote definitions or the note references', () => {
    const r = applyChange(BODY, { prefix: 'dawn, [^]', before: 'counting the boats.' }, 'watching the gulls.');
    expect(r).toEqual({ body: BODY.replace('counting the boats.', 'watching the gulls.') });
    expect((r as { body: string }).body).toContain('[^n1]watching');
    expect((r as { body: string }).body).toContain('[^n1]: The old harbour');
  });

  it('removes a passage, a footnote mark included, when it was deleted', () => {
    const r = applyChange(BODY, { prefix: 'at dawn, ', before: '[^]counting' }, '');
    expect((r as { body: string }).body).toContain('at dawn,  the boats.');
  });

  it('inserts at a position given by the text before it', () => {
    const r = applyChange(BODY, { prefix: 'The fog lifted slowly', before: '' }, ' and quietly');
    expect((r as { body: string }).body).toContain('The fog lifted slowly and quietly and the old');
  });

  it('adds the joiner of an untracked insertion only when the prefix needs it', () => {
    expect((applyChange(BODY, { prefix: 'lifted slowly', before: '', joiner: ' ' }, 'in the dark') as { body: string }).body).toContain('lifted slowly in the dark and');
    expect((applyChange(BODY, { prefix: 'lifted slowly', before: '' }, ' in the dark') as { body: string }).body).toContain('lifted slowly in the dark and');
  });

  it('writes a position found through a comment or a link as it reads', () => {
    const body = 'He saw {==the sea==}{>>which sea?<<} and [Marie](wyon:fiche/m1) there.\n';
    const r = applyChange(body, { prefix: 'saw ', before: 'the sea and Marie there.' }, 'nothing.');
    expect(r).toEqual({ body: 'He saw nothing.\n' });
  });

  it('keeps the markup around a passage it only cuts into', () => {
    const body = 'He saw {==the sea==}{>>which sea?<<} again.\n';
    expect(applyChange(body, { prefix: 'the ', before: 'sea' }, 'ocean')).toEqual({ body: 'He saw {==the ocean==}{>>which sea?<<} again.\n' });
  });

  it('uses the paragraph to choose between two equal passages', () => {
    const body = 'The old lighthouse stood.\nThen the old lighthouse fell.\n';
    expect(applyChange(body, { prefix: '', before: 'old lighthouse' }, 'tower')).toEqual({ error: expect.stringContaining('several times') });
    const r = applyChange(body, { prefix: '', before: 'old lighthouse', paragraph: 'Then the old lighthouse fell.' }, 'tower');
    expect(r).toEqual({ body: 'The old lighthouse stood.\nThen the tower fell.\n' });
  });

  it('still finds the passage when the words before it changed, using a shorter context', () => {
    const body = 'Completely new start slowly and the old lighthouse appeared.\n';
    const r = applyChange(body, { prefix: 'The fog lifted slowly and the ', before: 'old lighthouse' }, 'tower');
    expect(r).toEqual({ body: 'Completely new start slowly and the tower appeared.\n' });
  });

  it('refuses, with a reason, what it cannot place', () => {
    expect(applyChange(BODY, { prefix: 'nothing like this ', before: 'at all' }, 'x')).toEqual({ error: 'the passage is no longer in the text' });
    expect(applyChange(BODY, { prefix: '', before: '' }, 'x')).toEqual({ error: 'no context to place this insertion' });
  });

  it('keeps CRLF text readable and drops footnote placeholders from the proposal', () => {
    const r = applyChange('One two three.\r\n', { prefix: 'One ', before: 'two' }, 'deux[^]');
    expect(r).toEqual({ body: 'One deux three.\n' });
  });
});
