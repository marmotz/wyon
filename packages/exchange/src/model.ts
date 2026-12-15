/** A paragraph is a list of segments: plain text or a footnote carrying its own text. */
export type Segment = string | { readonly note: string };
export type Paragraph = readonly Segment[];

export interface TextNode {
  readonly kind: 'text';
  readonly id: string;
  readonly title: string;
  readonly paragraphs: readonly Paragraph[];
  /** Author notes: never exported (D71). */
  readonly authorNotes?: readonly string[];
}

export interface SectionNode {
  readonly kind: 'section';
  readonly title: string;
  readonly children: readonly (SectionNode | TextNode)[];
}

/** Feedback from an earlier round, re-exported so the person sees what was accepted or refused (D36). */
export interface PreviousComment {
  readonly id: number;
  readonly textId: string;
  /** Passage the comment is attached to; first occurrence inside the text is used. */
  readonly quote: string;
  readonly author: string;
  readonly text: string;
  readonly date?: string;
  readonly parentId?: number;
  readonly resolved?: boolean;
}

/** Subset of a typography profile (T14) used at export time. */
export interface ExportProfile {
  readonly font: string;
  /** Half-points. */
  readonly size: number;
  readonly firstLineIndentTwips: number;
  readonly lineTwips: number;
}

export const DEFAULT_PROFILE: ExportProfile = { font: 'Times New Roman', size: 24, firstLineIndentTwips: 567, lineTwips: 480 };

/** Plain text of a paragraph. A footnote is the token `[^]` so both sides compare the same way. */
export function paragraphText(paragraph: Paragraph): string {
  return paragraph.map((s) => (typeof s === 'string' ? s : '[^]')).join('');
}

export function flattenTexts(nodes: readonly (SectionNode | TextNode)[]): TextNode[] {
  return nodes.flatMap((n) => (n.kind === 'text' ? [n] : flattenTexts(n.children)));
}

/** Where footnotes go in formats without pages (D44). `footnote` = right after the text that carries them. */
export type NotesPlacement = 'footnote' | 'chapter-end' | 'book-end';

export interface BookMeta {
  readonly title: string;
  readonly author?: string;
  /** BCP 47 language tag, e.g. `en`, `fr`. */
  readonly language?: string;
}
