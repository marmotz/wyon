import { SPACE_CHARS, type TypographyProfile } from './profile';

/**
 * Typography rules of a profile applied to text (T33).
 * Pure, idempotent (applying twice gives the same result), and blind to protected zones: front matter,
 * code, URLs, link targets, note references and definitions, comment markers, HTML tags.
 */

const PROTECTED = new RegExp(
  [
    '^```[\\s\\S]*?^```[^\\n]*$', // fenced code
    '`[^`\\n]+`', // inline code
    '\\]\\([^)\\s]*\\)', // link or image target
    '<https?://[^>\\s]+>', // autolink
    'https?://[^\\s<>)\\]]+', // bare URL
    '^\\[\\^[^\\]\\s]+\\]:[ \\t]*(?:\\{[^}]*\\})?', // note definition label and flags
    '\\[\\^[^\\]\\s]+\\]', // note reference
    '\\{==|==\\}|\\{>>|<<\\}', // comment markers (boundaries)
    '</?[A-Za-z][^>]*>', // html tags
  ].join('|'),
  'gm',
);
const BOUNDARY_MARKERS = new Set(['{==', '==}', '{>>', '<<}']);
const FRONT_MATTER = /^---\n[\s\S]*?\n---(?:\n|$)/;

const NBSPS = '\u00a0\u202f';
const SPACE_CLASS = `[ ${NBSPS}]`;

function freeChars(text: string): [string, string] {
  const found: string[] = [];
  for (let code = 0xe000; code <= 0xf8ff && found.length < 2; code++) {
    const ch = String.fromCharCode(code);
    if (!text.includes(ch)) found.push(ch);
  }
  if (found.length < 2) throw new Error('no private-use character available');
  return [found[0], found[1]];
}

const isSpace = (c: string | undefined): boolean => c !== undefined && /[\s\u00a0\u202f]/.test(c);
const isWord = (c: string | undefined): boolean => c !== undefined && /[\p{L}\p{N}]/u.test(c);

export function applyTextRules(source: string, profile: TypographyProfile): string {
  const rules = profile.text;
  const frontMatter = FRONT_MATTER.exec(source)?.[0] ?? '';
  const body = source.slice(frontMatter.length);
  const [INLINE, BOUNDARY] = freeChars(source);
  const saved: string[] = [];
  let s = body.replace(PROTECTED, (match) => {
    saved.push(match);
    return BOUNDARY_MARKERS.has(match) ? BOUNDARY : INLINE;
  });

  // 1. ellipsis
  s = s.replace(/(?<!\.)\.{3}(?!\.)|…/g, rules.ellipsis);

  // 2. dialogue dash at the start of a line (a lone hyphen is a Markdown list marker: never touched)
  if (rules.dialogueDash) {
    const { char, spaceAfter } = rules.dialogueDash;
    s = s.replace(/^[ \t]*(?:--|—|–)(?![-—–])[ \t\u00a0\u202f]*(?=[^\s])/gm, `${char}${SPACE_CHARS[spaceAfter] || ''}`);
  }

  // 4. quotes and apostrophes from the straight characters
  const insideSpace = SPACE_CHARS[rules.spaceInsideQuotes];
  const SINGLE = /^[‘’‚‹›']$/;
  // Each straight character maps to the profile's pair of the same kind: single quotes for ', double for ".
  const pairFor = (single: boolean): { pair: { open: string; close: string }; spaced: boolean } | null => {
    if (SINGLE.test(rules.quotes.open) === single) return { pair: rules.quotes, spaced: true };
    if (SINGLE.test(rules.nestedQuotes.open) === single) return { pair: rules.nestedQuotes, spaced: false };
    return null;
  };
  const doubles = pairFor(false);
  const singles = pairFor(true);
  const opener = (c: string | undefined): boolean => c === undefined || isSpace(c) || c === BOUNDARY || /[([{«“‘—–]/.test(c);
  {
    let out = '';
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      const prev = i > 0 ? s[i - 1] : undefined;
      const next = s[i + 1];
      if (c === '"' && doubles) {
        const gap = doubles.spaced ? insideSpace : '';
        if (opener(prev) && !isSpace(next)) out += doubles.pair.open + gap;
        else if (!opener(prev)) out += gap + doubles.pair.close;
        else out += c;
      } else if (c === "'") {
        if (isWord(prev) && isWord(next)) out += rules.apostrophe;
        else if (singles && opener(prev) && !isSpace(next)) out += singles.pair.open + (singles.spaced ? insideSpace : '');
        else if (singles && !opener(prev) && !isWord(next)) out += (singles.spaced ? insideSpace : '') + singles.pair.close;
        else out += rules.apostrophe;
      } else {
        out += c;
      }
    }
    s = out;
  }
  // spacing inside the profile's own quote glyphs (only when the profile wants fixed spaces)
  if (rules.spaceInsideQuotes !== 'none' && rules.quotes.open !== '"') {
    const open = rules.quotes.open.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const close = rules.quotes.close.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    s = s.replace(new RegExp(`${open}${SPACE_CLASS}*(?=[^\\s${NBSPS}])`, 'g'), rules.quotes.open + insideSpace);
    s = s.replace(new RegExp(`(?<=[^\\s${NBSPS}])${SPACE_CLASS}*${close}`, 'g'), insideSpace + rules.quotes.close);
  }

  // 4b. aside dash (after the quote spacing, which can create the spaces it looks for): only a spaced hyphen inside a sentence
  if (rules.asideDash) {
    s = s.replace(new RegExp(`(?<=\\S)(${SPACE_CLASS})(?:--|-)(${SPACE_CLASS})(?=\\S)`, 'g'), (_m, before: string, after: string) => `${before}${rules.asideDash}${after}`);
  }

  // 5. fixed space before high punctuation
  const high = rules.highPunctuation;
  if (high.chars) {
    const fixed = SPACE_CHARS[high.space];
    const chars = [...high.chars];
    const out: string[] = [];
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (!chars.includes(c)) {
        out.push(c);
        continue;
      }
      // previous character, looking through spaces already written
      let k = out.length;
      while (k > 0 && /[ \u00a0\u202f]/.test(out[k - 1])) k--;
      const before = k > 0 ? out[k - 1] : undefined;
      const next = s[i + 1];
      const strong = c === '?' || c === '!';
      const prevOk = before !== undefined && /[\p{L}\p{N})\]»”’"]/u.test(before);
      const nextOk = next === undefined || isSpace(next) || next === BOUNDARY || (strong && (/[)\]»”’"…]/.test(next) || chars.includes(next)));
      const clock = c === ':' && before !== undefined && /\d/.test(before) && next !== undefined && /\d/.test(next);
      if (prevOk && nextOk && !clock) {
        out.length = k;
        if (fixed) out.push(fixed);
      }
      out.push(c);
    }
    s = out.join('');
  }

  let index = 0;
  s = s.replace(new RegExp(`[${INLINE}${BOUNDARY}]`, 'g'), () => saved[index++]);
  return frontMatter + s;
}
