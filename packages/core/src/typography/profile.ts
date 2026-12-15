import { parse, stringify } from 'yaml';

/** Spacing character choices, written by name in the YAML so the file stays readable. */
export type SpaceKind = 'none' | 'space' | 'nbsp' | 'narrow-nbsp';

export const SPACE_CHARS: Record<SpaceKind, string> = {
  none: '',
  space: ' ',
  nbsp: '\u00a0',
  'narrow-nbsp': '\u202f',
};

export interface QuotePair {
  readonly open: string;
  readonly close: string;
}

/** Rules applied to the text itself, while writing and at export (D86, first part). */
export interface TextRules {
  /** Main quotation marks, also used to convert the straight `"`. */
  readonly quotes: QuotePair;
  /** Quotation inside a quotation, also used to convert the straight `'` when it opens one. */
  readonly nestedQuotes: QuotePair;
  /** Space kept inside the main quotes: « text » in French, none in English. */
  readonly spaceInsideQuotes: SpaceKind;
  /** Letter + straight quote becomes this character. */
  readonly apostrophe: string;
  readonly ellipsis: string;
  /** Replaces `--` or an em/en dash at the start of a line. Null: no dialogue dash in this language. */
  readonly dialogueDash: { readonly char: string; readonly spaceAfter: SpaceKind } | null;
  /** Replaces a spaced hyphen or `--` inside a sentence. Null: leave as written. */
  readonly asideDash: string | null;
  /** Characters preceded by a fixed space (French: ? ! : ;). Empty: nothing. */
  readonly highPunctuation: { readonly chars: string; readonly space: SpaceKind };
}

/** Rules applied at export only (D86, second part). The editor keeps its own look. */
export interface LayoutRules {
  readonly font: string;
  /** Half-points, as in Word. */
  readonly size: number;
  readonly firstLineIndentTwips: number;
  readonly lineTwips: number;
  readonly justified: boolean;
  readonly hyphenation: boolean;
  readonly paragraphSpacingTwips: number;
}

export interface TypographyProfile {
  readonly id: string;
  readonly name: string;
  /** BCP 47 code of the language the profile is made for. */
  readonly language: string;
  readonly text: TextRules;
  readonly layout: LayoutRules;
  /** Unknown keys found in the file, kept so a newer file is not damaged (T12). */
  readonly extra: Readonly<Record<string, unknown>>;
}

export interface ParseResult {
  readonly profile: TypographyProfile;
  readonly warnings: readonly string[];
}

export const DEFAULT_LAYOUT: LayoutRules = {
  font: 'Times New Roman',
  size: 24,
  firstLineIndentTwips: 567,
  lineTwips: 480,
  justified: false,
  hyphenation: false,
  paragraphSpacingTwips: 0,
};

export const NEUTRAL_TEXT: TextRules = {
  quotes: { open: '"', close: '"' },
  nestedQuotes: { open: "'", close: "'" },
  spaceInsideQuotes: 'none',
  apostrophe: "'",
  ellipsis: '...',
  dialogueDash: null,
  asideDash: null,
  highPunctuation: { chars: '', space: 'none' },
};

const SPACES = new Set<string>(Object.keys(SPACE_CHARS));

type Raw = Record<string, unknown>;
const isObject = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);

function str(raw: Raw, key: string, fallback: string, warnings: string[], where: string): string {
  const v = raw[key];
  if (v === undefined) return fallback;
  if (typeof v === 'string') return v;
  warnings.push(`${where}.${key}: expected text, kept "${fallback}"`);
  return fallback;
}

function num(raw: Raw, key: string, fallback: number, warnings: string[], where: string): number {
  const v = raw[key];
  if (v === undefined) return fallback;
  if (typeof v === 'number' && Number.isFinite(v) && v >= 0) return v;
  warnings.push(`${where}.${key}: expected a positive number, kept ${fallback}`);
  return fallback;
}

function bool(raw: Raw, key: string, fallback: boolean, warnings: string[], where: string): boolean {
  const v = raw[key];
  if (v === undefined) return fallback;
  if (typeof v === 'boolean') return v;
  warnings.push(`${where}.${key}: expected true or false, kept ${fallback}`);
  return fallback;
}

function space(raw: Raw, key: string, fallback: SpaceKind, warnings: string[], where: string): SpaceKind {
  const v = raw[key];
  if (v === undefined) return fallback;
  if (typeof v === 'string' && SPACES.has(v)) return v as SpaceKind;
  warnings.push(`${where}.${key}: unknown space "${String(v)}", kept ${fallback}`);
  return fallback;
}

function pair(raw: unknown, fallback: QuotePair, warnings: string[], where: string): QuotePair {
  if (raw === undefined) return fallback;
  if (!isObject(raw)) {
    warnings.push(`${where}: expected open and close, kept the default`);
    return fallback;
  }
  return { open: str(raw, 'open', fallback.open, warnings, where), close: str(raw, 'close', fallback.close, warnings, where) };
}

const KNOWN = new Set(['id', 'name', 'language', 'text', 'layout']);

/** Tolerant reading (T12): a bad value falls back to the default and is reported, never fatal. */
export function parseProfile(source: string, defaults: { text: TextRules; layout: LayoutRules } = { text: NEUTRAL_TEXT, layout: DEFAULT_LAYOUT }): ParseResult {
  const warnings: string[] = [];
  let doc: unknown;
  try {
    doc = parse(source);
  } catch (error) {
    return {
      profile: { id: 'invalid', name: 'Invalid profile', language: 'und', ...defaults, extra: {} },
      warnings: [`not valid YAML: ${(error as Error).message.split('\n')[0]}`],
    };
  }
  const raw: Raw = isObject(doc) ? doc : {};
  if (!isObject(doc)) warnings.push('the file is not a mapping');
  const text = isObject(raw['text']) ? raw['text'] : {};
  const layout = isObject(raw['layout']) ? raw['layout'] : {};
  const d = defaults.text;

  let dialogueDash = d.dialogueDash;
  if (text['dialogueDash'] === null) {
    dialogueDash = null;
  } else if (isObject(text['dialogueDash'])) {
    dialogueDash = {
      char: str(text['dialogueDash'], 'char', d.dialogueDash?.char ?? '—', warnings, 'text.dialogueDash'),
      spaceAfter: space(text['dialogueDash'], 'spaceAfter', d.dialogueDash?.spaceAfter ?? 'nbsp', warnings, 'text.dialogueDash'),
    };
  }
  let highPunctuation = d.highPunctuation;
  if (isObject(text['highPunctuation'])) {
    highPunctuation = {
      chars: str(text['highPunctuation'], 'chars', d.highPunctuation.chars, warnings, 'text.highPunctuation'),
      space: space(text['highPunctuation'], 'space', d.highPunctuation.space, warnings, 'text.highPunctuation'),
    };
  }
  const asideRaw = text['asideDash'];
  const asideDash = asideRaw === null ? null : typeof asideRaw === 'string' ? asideRaw : d.asideDash;
  if (asideRaw !== undefined && asideRaw !== null && typeof asideRaw !== 'string') warnings.push('text.asideDash: expected text or null');

  const l = defaults.layout;
  const extra: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (!KNOWN.has(k)) extra[k] = v;
  }
  const id = str(raw, 'id', '', warnings, 'profile');
  if (!id) warnings.push('profile.id is missing');

  return {
    profile: {
      id: id || 'unnamed',
      name: str(raw, 'name', id || 'Unnamed profile', warnings, 'profile'),
      language: str(raw, 'language', 'und', warnings, 'profile'),
      text: {
        quotes: pair(text['quotes'], d.quotes, warnings, 'text.quotes'),
        nestedQuotes: pair(text['nestedQuotes'], d.nestedQuotes, warnings, 'text.nestedQuotes'),
        spaceInsideQuotes: space(text, 'spaceInsideQuotes', d.spaceInsideQuotes, warnings, 'text'),
        apostrophe: str(text, 'apostrophe', d.apostrophe, warnings, 'text'),
        ellipsis: str(text, 'ellipsis', d.ellipsis, warnings, 'text'),
        dialogueDash,
        asideDash,
        highPunctuation,
      },
      layout: {
        font: str(layout, 'font', l.font, warnings, 'layout'),
        size: num(layout, 'size', l.size, warnings, 'layout'),
        firstLineIndentTwips: num(layout, 'firstLineIndentTwips', l.firstLineIndentTwips, warnings, 'layout'),
        lineTwips: num(layout, 'lineTwips', l.lineTwips, warnings, 'layout'),
        justified: bool(layout, 'justified', l.justified, warnings, 'layout'),
        hyphenation: bool(layout, 'hyphenation', l.hyphenation, warnings, 'layout'),
        paragraphSpacingTwips: num(layout, 'paragraphSpacingTwips', l.paragraphSpacingTwips, warnings, 'layout'),
      },
      extra,
    },
    warnings,
  };
}

export function stringifyProfile(profile: TypographyProfile): string {
  const { extra, ...rest } = profile;
  return stringify({ ...rest, ...extra }, { lineWidth: 0 });
}
