import { describe, expect, it, vi } from 'vitest';
import { createSpelling, type SpellingState } from './spelling';
import { fakeSpellSession } from './spelling.fake';

describe('spelling', () => {
  it('sets the language and makes the session dictionary match the words', async () => {
    const fake = fakeSpellSession(['stale', 'kept']);
    const add = vi.spyOn(fake.session, 'addWordToSpellCheckerDictionary');
    await createSpelling(fake.session, async () => ({ language: 'en-GB', words: ['kept', 'new', 'new'] })).sync();
    expect(fake.languages).toEqual([['en-GB']]);
    expect(fake.words()).toEqual(['kept', 'new']);
    expect(add.mock.calls).toEqual([['new']]);
  });

  it('ignores a language the session does not offer, and still applies the words', async () => {
    const fake = fakeSpellSession();
    await createSpelling(fake.session, async () => ({ language: 'xx', words: ['Wyon'] })).sync();
    expect(fake.languages).toEqual([]);
    expect(fake.words()).toEqual(['Wyon']);
  });

  it('runs one call at a time, so the last state wins', async () => {
    const fake = fakeSpellSession();
    const states: SpellingState[] = [
      { language: 'fr', words: ['un'] },
      { language: 'en-US', words: ['two'] },
    ];
    let first = true;
    const spelling = createSpelling(fake.session, async () => {
      if (first) {
        first = false;
        await new Promise((done) => setTimeout(done, 10));
      }
      return states.shift()!;
    });
    await Promise.all([spelling.sync(), spelling.sync()]);
    expect(fake.languages).toEqual([['fr'], ['en-US']]);
    expect(fake.words()).toEqual(['two']);
  });

  it('never rejects, and goes on after a failure', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const fake = fakeSpellSession();
    let calls = 0;
    const spelling = createSpelling(fake.session, async () => {
      if (++calls === 1) throw new Error('unreadable dictionary');
      return { language: 'fr', words: ['ok'] };
    });
    await expect(spelling.sync()).resolves.toBeUndefined();
    await spelling.sync();
    expect(warn).toHaveBeenCalledOnce();
    expect(fake.words()).toEqual(['ok']);
    warn.mockRestore();
  });
});
