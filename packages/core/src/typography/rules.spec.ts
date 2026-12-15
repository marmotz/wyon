import { describe, expect, it } from 'vitest';
import { applyTextRules } from './rules';
import { NB, starter } from '../../test/language-helpers';

const fr = starter('fr');
const us = starter('en-US');
const gb = starter('en-GB');
const f = (t: string): string => applyTextRules(t, fr);

describe('French rules', () => {
  it('converts straight quotes with fixed spaces inside', () => {
    expect(f('Il dit "Bonjour" à tous.')).toBe(`Il dit «${NB}Bonjour${NB}» à tous.`);
  });

  it('fixes the spaces inside existing guillemets', () => {
    expect(f('«Bonjour»')).toBe(`«${NB}Bonjour${NB}»`);
    expect(f('«  Bonjour  »')).toBe(`«${NB}Bonjour${NB}»`);
  });

  it('puts a fixed space before ? ! : ; whether written or not', () => {
    expect(f('Vraiment?')).toBe(`Vraiment${NB}?`);
    expect(f('Vraiment ?')).toBe(`Vraiment${NB}?`);
    expect(f('Quoi !')).toBe(`Quoi${NB}!`);
    expect(f('Attention: danger')).toBe(`Attention${NB}: danger`);
    expect(f('Oui; non')).toBe(`Oui${NB}; non`);
    expect(f('Quoi?!')).toBe(`Quoi${NB}?!`);
    expect(f('Vraiment ? Oui')).toBe(`Vraiment${NB}? Oui`);
  });

  it('leaves alone what is not prose punctuation', () => {
    expect(f('Rendez-vous à 12:30')).toBe('Rendez-vous à 12:30');
    expect(f('Note:texte')).toBe('Note:texte');
    expect(f(':)')).toBe(':)');
    expect(f('?')).toBe('?');
    expect(f('Ah…?')).toBe('Ah…?');
  });

  it('handles a punctuation mark right before a closing guillemet', () => {
    expect(f('Il demanda "Vraiment?"')).toBe(`Il demanda «${NB}Vraiment${NB}?${NB}»`);
  });

  it('converts apostrophes and ellipsis', () => {
    expect(f("l'homme d'hier n'est pas là...")).toBe('l’homme d’hier n’est pas là…');
    expect(f('Et puis....')).toBe('Et puis....');
  });

  it('converts a dialogue dash at the start of a line, never a list marker or a rule', () => {
    expect(f('-- Bonjour')).toBe(`—${NB}Bonjour`);
    expect(f('—Bonjour')).toBe(`—${NB}Bonjour`);
    expect(f('— Bonjour')).toBe(`—${NB}Bonjour`);
    expect(f('- un élément de liste')).toBe('- un élément de liste');
    expect(f('---')).toBe('---');
    expect(f('une phrase\n-- Réponse')).toBe(`une phrase\n—${NB}Réponse`);
  });

  it('converts a spaced hyphen inside a sentence into an aside dash', () => {
    expect(f('Paul - le frère - arriva')).toBe('Paul – le frère – arriva');
    expect(f('Paul — le frère — arriva')).toBe('Paul — le frère — arriva');
    expect(f('un porte-monnaie')).toBe('un porte-monnaie');
  });
});

describe('English rules', () => {
  it('American: curly double quotes, single inside, no fixed spaces', () => {
    expect(applyTextRules('He said "Hello" and \'bye\'. Don\'t go?', us)).toBe('He said “Hello” and ‘bye’. Don’t go?');
    expect(applyTextRules('Really ?', us)).toBe('Really ?');
  });

  it('British: single quotes are the main ones, double inside', () => {
    expect(applyTextRules('He said \'Hello\' and "bye". Don\'t go.', gb)).toBe('He said ‘Hello’ and “bye”. Don’t go.');
  });

  it('does not touch dialogue dashes in a language without one', () => {
    expect(applyTextRules('-- Hello', us)).toBe('-- Hello');
  });
});

describe('protected zones', () => {
  it('leaves front matter, code, URLs, link targets, note references and comment markers untouched', () => {
    const input = [
      '---',
      'title: "A title"',
      'id: txt-1',
      '---',
      'Voir `code "x"?` et https://example.com/a?b=1;c et [lien](wyon:fiche/ab"c) ici?',
      'Texte[^n1]? Puis {==passage "cité"==}{>>vrai ?<<}.',
      '',
      '```',
      'print("hello")?',
      '```',
      '',
      '[^n1]: {todo} Une note "simple" ?',
    ].join('\n');
    const out = applyTextRules(input, fr);
    expect(out).toContain('title: "A title"');
    expect(out).toContain('`code "x"?`');
    expect(out).toContain('https://example.com/a?b=1;c');
    expect(out).toContain('(wyon:fiche/ab"c)');
    expect(out).toContain('print("hello")?');
    expect(out).toContain('[^n1]: {todo} Une note');
    expect(out).toContain(`ici${NB}?`);
    expect(out).toContain(`{==passage «${NB}cité${NB}»==}`);
    expect(out).toContain(`{>>vrai${NB}?<<}`);
    expect(out).toContain(`Une note «${NB}simple${NB}»${NB}?`);
  });

  it('works when the text already contains private-use characters', () => {
    expect(f(' Vraiment?')).toBe(` Vraiment${NB}?`);
  });
});

describe('idempotence and stability', () => {
  const samples = [
    'Il dit "Bonjour"? Oui; peut-être: non !',
    "-- C'est l'heure...\n-- Quoi ?\n- liste\n",
    '---\nid: a\n---\n«Salut» [^x] et {>>ok?<<}',
    'He said "Hello" and \'bye\'. Rock \'n\' roll...',
  ];
  it('applying twice equals applying once, for every profile', () => {
    for (const profile of [fr, us, gb]) {
      for (const sample of samples) {
        const once = applyTextRules(sample, profile);
        expect(applyTextRules(once, profile)).toBe(once);
      }
    }
  });

  it('fuzz: idempotent on random text made of tricky characters', () => {
    const alphabet = ['a', 'B', ' ', ' ', '\u00a0', '\n', '"', "'", '?', '!', ':', ';', '.', '-', '—', '«', '»', '“', '”', '’', '`', '[', ']', '(', ')', '^', '{', '}', '=', '>', '<', '1', '2', 'é', '…', '*'];
    let seed = 11;
    const rand = (): number => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
    for (let round = 0; round < 3000; round++) {
      const text = Array.from({ length: 1 + Math.floor(rand() * 40) }, () => alphabet[Math.floor(rand() * alphabet.length)]).join('');
      for (const profile of [fr, us, gb]) {
        const once = applyTextRules(text, profile);
        const twice = applyTextRules(once, profile);
        if (twice !== once) throw new Error(`not idempotent (${profile.id}): ${JSON.stringify(text)} -> ${JSON.stringify(once)} -> ${JSON.stringify(twice)}`);
      }
    }
  });

  it('never loses or adds a letter or digit', () => {
    const alphabet = ['a', 'B', ' ', '"', "'", '?', '!', ':', '.', '-', '1', 'é', '\n', '«', '»'];
    let seed = 3;
    const rand = (): number => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
    const letters = (t: string): string => t.replace(/[^\p{L}\p{N}]/gu, '');
    for (let round = 0; round < 2000; round++) {
      const text = Array.from({ length: 1 + Math.floor(rand() * 40) }, () => alphabet[Math.floor(rand() * alphabet.length)]).join('');
      expect(letters(applyTextRules(text, fr))).toBe(letters(text));
    }
  });
});

describe('typing: rules applied after each typed character', () => {
  /** What the editor will do: after each character, apply the rules to the paragraph. */
  function typeIn(text: string, profile = fr): string {
    let current = '';
    for (const ch of text) current = applyTextRules(current + ch, profile);
    return current;
  }

  it('gives the same result as applying the rules to the whole text', () => {
    for (const sample of [
      'Il dit "Bonjour", puis "Au revoir" ... Vraiment? Oui; non: peut-être!',
      "L'homme n'est pas là. -- Quoi ?",
      'Un "test" simple.',
    ]) {
      expect(typeIn(sample)).toBe(applyTextRules(sample, fr));
    }
  });

  it('opens the quote as soon as it is typed', () => {
    expect(typeIn('Il dit "')).toBe(`Il dit «${NB}`);
  });
});
