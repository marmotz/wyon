/**
 * Reading the prose of a text (T15): footnote definitions, inline syntaxes, plain text.
 * One place knows the syntaxes, so word counts, exports and feedback placement agree.
 */

/** A note definition: `[^id]: {flags} content`. No flag (or only `todo`/`done`) means a real footnote. */
export interface NoteDefinition {
  readonly id: string;
  readonly flags: readonly string[];
  readonly text: string;
}

const DEFINITION = /^\[\^([\w-]+)\]:[ \t]*(?:\{([^}\n]*)\}[ \t]*)?(.*)$/;

/** True for a note meant for the reader. Author and review notes are working material (D71). */
export function isFootnote(note: NoteDefinition): boolean {
  return !note.flags.includes('author') && !note.flags.includes('review');
}

export interface SplitBody {
  /** Non-empty prose lines, one paragraph each (T40), without note definitions. */
  readonly paragraphs: readonly string[];
  /** Definitions by id, the first one wins. */
  readonly notes: ReadonlyMap<string, NoteDefinition>;
}

/** Splits a body into paragraphs and note definitions. Never throws. */
export function splitBody(body: string): SplitBody {
  const paragraphs: string[] = [];
  const notes = new Map<string, NoteDefinition>();
  for (const line of body.replace(/\r\n?/g, '\n').split('\n')) {
    const definition = DEFINITION.exec(line);
    if (definition) {
      if (!notes.has(definition[1])) {
        notes.set(definition[1], {
          id: definition[1],
          flags: (definition[2] ?? '').split(/[\s,]+/).filter(Boolean),
          text: definition[3],
        });
      }
    } else if (line.trim() !== '') {
      paragraphs.push(line);
    }
  }
  return { paragraphs, notes };
}

/** A piece of a prose line: readable text (with its position in the raw line) or a note reference. */
export type Token =
  | {
      readonly kind: 'text';
      readonly text: string;
      /** Index in the raw line of the first character. */
      readonly raw: number;
      /** Raw range of the whole syntax this text sits in (a commented passage, a link); equals the text itself for plain prose. */
      readonly outer: readonly [number, number];
    }
  | { readonly kind: 'ref'; readonly id: string; readonly start: number; readonly end: number };

const INLINE = /\{==([^]*?)==\}\{>>[^]*?<<\}|\{>>[^]*?<<\}|\[\^([\w-]+)\](?!:)|\[([^\]\n]*)\]\([^)\n]*\)/g;

/**
 * Cuts a prose line into readable text and note references. A commented passage `{==x==}{>>c<<}` reads as
 * `x`, a lone comment disappears, a link reads as its label.
 */
export function tokenize(line: string): Token[] {
  const tokens: Token[] = [];
  const text = (value: string, raw: number, outer: readonly [number, number] = [raw, raw + value.length]): void => {
    if (value !== '') {
      tokens.push({ kind: 'text', text: value, raw, outer });
    }
  };
  let last = 0;
  for (const match of line.matchAll(INLINE)) {
    const start = match.index;
    text(line.slice(last, start), last);
    if (match[2] !== undefined) {
      tokens.push({ kind: 'ref', id: match[2], start, end: start + match[0].length });
    } else if (match[1] !== undefined) {
      text(match[1], start + 3, [start, start + match[0].length]);
    } else if (match[3] !== undefined) {
      text(match[3], start + 1, [start, start + match[0].length]);
    }
    last = start + match[0].length;
  }
  text(line.slice(last), last);
  return tokens;
}

/** Readable text of a line, without note references. */
export function readableText(line: string): string {
  return tokenize(line)
    .map((t) => (t.kind === 'text' ? t.text : ''))
    .join('');
}

/**
 * Text of a line as the exchange formats see it: a note reference is `[^]`. `starts[i]` and `ends[i]` give
 * the raw range that plain character `i` comes from, so a change found in plain text can be written back.
 */
export interface PlainLine {
  readonly plain: string;
  readonly starts: readonly number[];
  readonly ends: readonly number[];
  /** Pieces of readable text that sit inside some syntax, with their plain range and the raw range of the syntax. */
  readonly wrapped: readonly { readonly first: number; readonly last: number; readonly outer: readonly [number, number] }[];
}

/**
 * Raw range to replace for plain characters `from` to `to` (inclusive). A commented passage or a link that the
 * range covers entirely goes with its syntax; one it only cuts into keeps its markup around the rest.
 */
export function rawRange(line: PlainLine, from: number, to: number): [number, number] {
  let start = line.starts[from];
  let end = line.ends[to];
  for (const w of line.wrapped) {
    if (from <= w.first && to >= w.last) {
      start = Math.min(start, w.outer[0]);
      end = Math.max(end, w.outer[1]);
    }
  }
  return [start, end];
}

export function plainLine(line: string): PlainLine {
  let plain = '';
  const starts: number[] = [];
  const ends: number[] = [];
  const wrapped: { first: number; last: number; outer: readonly [number, number] }[] = [];
  for (const token of tokenize(line)) {
    if (token.kind === 'text') {
      if (token.outer[0] !== token.raw || token.outer[1] !== token.raw + token.text.length) {
        wrapped.push({ first: plain.length, last: plain.length + token.text.length - 1, outer: token.outer });
      }
      for (let i = 0; i < token.text.length; i++) {
        starts.push(token.raw + i);
        ends.push(token.raw + i + 1);
      }
      plain += token.text;
    } else {
      for (let i = 0; i < 3; i++) {
        starts.push(token.start);
        ends.push(token.end);
      }
      plain += '[^]';
    }
  }
  return { plain, starts, ends, wrapped };
}

const WORD = /[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu;

export function countWordsIn(text: string): number {
  return (text.match(WORD) ?? []).length;
}

/**
 * Words of the manuscript (progress.md): prose and footnotes count, author and review notes, comments and
 * markup do not.
 */
export function countWords(body: string): number {
  const { paragraphs, notes } = splitBody(body);
  let total = 0;
  for (const paragraph of paragraphs) {
    total += countWordsIn(readableText(paragraph));
  }
  for (const note of notes.values()) {
    if (isFootnote(note)) {
      total += countWordsIn(readableText(note.text));
    }
  }
  return total;
}
