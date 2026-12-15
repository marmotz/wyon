/** Interface strings of one language: the content of its `ui.json`. */
export type UiStrings = Readonly<Record<string, string>>;

export type MessageParams = Readonly<Record<string, string | number>>;

/** Index of the brace closing the one opened at `open`, or -1. */
function closingBrace(text: string, open: number): number {
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    if (text[i] === '{') depth++;
    else if (text[i] === '}' && --depth === 0) return i;
  }
  return -1;
}

/**
 * Minimal ICU message formatting: `{name}` placeholders and `{count, plural, =0 {..} one {..} other {..}}`
 * (`#` stands for the number). Interface plurals in the app go through Transloco; this is the same
 * syntax for code that has no UI framework, such as the core or the shell. Unknown names stay as written.
 */
export function formatMessage(message: string, params: MessageParams = {}, locale = 'en'): string {
  let out = '';
  let i = 0;
  while (i < message.length) {
    const c = message[i];
    if (c !== '{') {
      out += c;
      i++;
      continue;
    }
    const end = closingBrace(message, i);
    if (end < 0) {
      out += message.slice(i);
      break;
    }
    const body = message.slice(i + 1, end);
    const plural = /^\s*([\w.-]+)\s*,\s*plural\s*,/.exec(body);
    if (plural) {
      const value = params[plural[1]];
      out += typeof value === 'number' ? pluralBranch(body.slice(plural[0].length), value, params, locale) : message.slice(i, end + 1);
    } else {
      const name = body.trim();
      out += name in params ? String(params[name]) : message.slice(i, end + 1);
    }
    i = end + 1;
  }
  return out;
}

function pluralBranch(branches: string, count: number, params: MessageParams, locale: string): string {
  const table = new Map<string, string>();
  let i = 0;
  while (i < branches.length) {
    const key = /^\s*(=\d+|\w+)\s*\{/.exec(branches.slice(i));
    if (!key) break;
    const open = i + key[0].length - 1;
    const end = closingBrace(branches, open);
    if (end < 0) break;
    table.set(key[1], branches.slice(open + 1, end));
    i = end + 1;
  }
  const chosen = table.get(`=${count}`) ?? table.get(new Intl.PluralRules(locale).select(count)) ?? table.get('other') ?? '';
  return formatMessage(chosen.replace(/#/g, String(count)), params, locale);
}

/** Builds a translate function over a language's strings, falling back to a default language, then to the key. */
export function createTranslator(
  strings: UiStrings,
  locale: string,
  fallback: UiStrings = {},
): (key: string, params?: MessageParams) => string {
  return (key, params) => {
    const message = strings[key] ?? fallback[key];
    return message === undefined ? key : formatMessage(message, params, locale);
  };
}
