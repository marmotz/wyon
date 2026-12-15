import { diffArrays, diffWordsWithSpace } from 'diff';

/** One readable block of difference between an old text and the current text. */
export interface Hunk {
  /** Offsets in the CURRENT text of the range this block covers. */
  readonly start: number;
  readonly end: number;
  /** What the old version had there ("" when the block is a pure addition). */
  readonly oldText: string;
  /** What the current text has there ("" when the block is a pure deletion). */
  readonly newText: string;
  readonly addedWords: number;
  readonly removedWords: number;
}

export interface DiffStats {
  readonly added: number;
  readonly removed: number;
}

export const DEFAULT_MERGE_GAP = 3;

const countWords = (text: string): number => (text.match(/[\p{L}\p{N}]+/gu) ?? []).length;

interface Piece {
  readonly kind: 'same' | 'add' | 'del';
  readonly text: string;
}

/** Splits keeping each line break with its line, so joining the parts gives the text back exactly. */
const lines = (text: string): string[] => (text === '' ? [] : text.split(/(?<=\n)/));

/** Paragraph level first (fast), then words only inside paragraphs that changed. */
function pieces(oldText: string, currentText: string): Piece[] {
  const out: Piece[] = [];
  const push = (kind: Piece['kind'], text: string): void => {
    if (text !== '') {
      out.push({ kind, text });
    }
  };
  const parts = diffArrays(lines(oldText), lines(currentText));

  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    const next = parts[i + 1];
    if (!part.added && !part.removed) {
      push('same', part.value.join(''));
    } else if (part.removed && next?.added) {
      for (const w of diffWordsWithSpace(part.value.join(''), next.value.join(''))) {
        push(w.added ? 'add' : w.removed ? 'del' : 'same', w.value);
      }
      i += 1;
    } else if (part.removed) {
      push('del', part.value.join(''));
    } else {
      push('add', part.value.join(''));
    }
  }
  return out.reduce<Piece[]>((merged, piece) => {
    const last = merged[merged.length - 1];
    if (last && last.kind === 'same' && piece.kind === 'same') {
      merged[merged.length - 1] = { kind: 'same', text: last.text + piece.text };
    } else {
      merged.push(piece);
    }
    return merged;
  }, []);
}

/**
 * Blocks of difference. Changes separated by at most `mergeGap` unchanged words are merged into one
 * block, because for an author a few scattered words are clearer as a single passage (D80).
 */
export function diffHunks(oldText: string, currentText: string, mergeGap = DEFAULT_MERGE_GAP): Hunk[] {
  const all = pieces(oldText, currentText);
  const hunks: Hunk[] = [];
  let position = 0;
  let open: { start: number; end: number; oldText: string; newText: string } | null = null;
  let pendingSame = '';
  const close = (): void => {
    if (open) {
      hunks.push({
        start: open.start,
        end: open.end,
        oldText: open.oldText,
        newText: open.newText,
        addedWords: countWords(open.newText),
        removedWords: countWords(open.oldText),
      });
      open = null;
    }
  };
  for (const piece of all) {
    if (piece.kind === 'same') {
      if (open) {
        if (countWords(piece.text) <= mergeGap && !/\n\s*\n/.test(piece.text)) {
          // short gap: keep it inside the block if another change follows; decided on next change
          pendingSame = piece.text;
        } else {
          close();
          pendingSame = '';
        }
      }
      position += piece.text.length;
      continue;
    }
    if (open && pendingSame) {
      open.oldText += pendingSame;
      open.newText += pendingSame;
      open.end = position;
      pendingSame = '';
    }
    if (!open) {
      open = { start: position, end: position, oldText: '', newText: '' };
    }
    if (piece.kind === 'add') {
      open.newText += piece.text;
      position += piece.text.length;
      open.end = position;
    } else {
      open.oldText += piece.text;
    }
  }
  close();
  return hunks;
}

export function diffStats(oldText: string, currentText: string): DiffStats {
  let added = 0;
  let removed = 0;
  for (const piece of pieces(oldText, currentText)) {
    if (piece.kind === 'add') added += countWords(piece.text);
    else if (piece.kind === 'del') removed += countWords(piece.text);
  }
  return { added, removed };
}

/** Takes one block from the old version: the current text gets the old passage back. */
export function applyHunk(currentText: string, hunk: Hunk): string {
  return currentText.slice(0, hunk.start) + hunk.oldText + currentText.slice(hunk.end);
}

/**
 * Takes several blocks at once. They all refer to the same current text, so they are applied from the
 * end to the start: earlier offsets stay valid.
 */
export function applyHunks(currentText: string, hunks: readonly Hunk[]): string {
  return [...hunks].sort((a, b) => b.start - a.start).reduce((text, hunk) => applyHunk(text, hunk), currentText);
}
