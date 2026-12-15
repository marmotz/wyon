import { plainLine, rawRange, splitBody } from '../body';

/** Where a change goes: the text just before it and the passage it replaces. */
export interface ChangeLocator {
  /** Up to 40 characters of plain text before the change (`[^]` stands for a footnote). */
  readonly prefix: string;
  /** Passage to replace; empty for a pure insertion. */
  readonly before: string;
  /** Paragraph as exported, to prefer the right one when the same words occur twice. */
  readonly paragraph?: string;
  /** Text put in a pure insertion in front of the new text when the prefix has no trailing space. */
  readonly joiner?: string;
}

export type ApplyResult = { readonly body: string } | { readonly error: string };

interface Candidate {
  readonly line: number;
  readonly from: number;
  readonly to: number;
}

const TAILS = [Infinity, 20, 10];

/**
 * Writes a proposed change into the prose. The passage is looked for in the readable text of each paragraph
 * (comments, note references and links are skipped, as in the exports) and written back at its raw position.
 * Refuses, with a reason, when the passage cannot be found or is ambiguous: nothing is guessed.
 */
export function applyChange(body: string, locator: ChangeLocator, replacement: string): ApplyResult {
  const lines = body.replace(/\r\n?/g, '\n').split('\n');
  const { paragraphs } = splitBody(body);
  const prose = new Set(paragraphs);
  const plains = lines.map((line) => (prose.has(line) ? plainLine(line) : null));
  const insertion = locator.before === '';
  const text = replacement.replace(/\[\^\]/g, '');

  for (const tail of TAILS) {
    const prefix = tail === Infinity ? locator.prefix : locator.prefix.slice(-tail);
    if (prefix === '' && insertion) {
      break;
    }
    const needle = prefix + locator.before;
    const found: Candidate[] = [];
    plains.forEach((p, line) => {
      if (!p) return;
      for (let at = p.plain.indexOf(needle); at !== -1; at = p.plain.indexOf(needle, at + 1)) {
        found.push({ line, from: at + prefix.length, to: at + needle.length });
      }
    });
    if (found.length === 0) {
      continue;
    }
    let chosen = found;
    if (found.length > 1 && locator.paragraph !== undefined) {
      const preferred = found.filter((c) => plains[c.line]!.plain === locator.paragraph);
      if (preferred.length > 0) chosen = preferred;
    }
    if (chosen.length > 1) {
      return { error: 'the passage occurs several times: place this change by hand' };
    }
    const hit = chosen[0];
    const p = plains[hit.line]!;
    const raw = lines[hit.line];
    let from: number;
    let to: number;
    let inserted = text;
    if (insertion) {
      // after the last character of the prefix
      from = to = p.ends[hit.from - 1];
      if (locator.joiner !== undefined && !/\s$/.test(prefix)) inserted = locator.joiner + text;
    } else {
      [from, to] = rawRange(p, hit.from, hit.to - 1);
    }
    lines[hit.line] = raw.slice(0, from) + inserted + raw.slice(to);
    return { body: lines.join('\n') };
  }
  return { error: insertion && locator.prefix === '' ? 'no context to place this insertion' : 'the passage is no longer in the text' };
}
