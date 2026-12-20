/**
 * The reasons the readers give for a value or a file they cannot use. They are written in English where they
 * arise; this table gives each one a stable code so the interface can show it in its own language.
 */
export const REASON_CODES: Readonly<Record<string, string>> = {
  'expected text': 'expected-text',
  'expected a list': 'expected-list',
  'some items are not text and were ignored': 'items-not-text',
  'a link without a target was ignored': 'link-without-target',
  'an appearance without a text was ignored': 'appearance-without-text',
  'expected { color: "#rrggbb" } or { image: "avatars/<id>.png" }': 'expected-avatar',
  'an entry that is not a mapping was ignored': 'entry-not-mapping',
  'an entry that is neither a section nor a text was ignored': 'entry-unknown',
  'not valid YAML': 'invalid-yaml',
  'expected a mapping': 'expected-mapping',
  'expected an id': 'expected-id',
  'expected a colour': 'expected-colour',
  'expected YYYY, YYYY-MM or YYYY-MM-DD': 'expected-date',
  'expected an identifier': 'expected-identifier',
  'expected a list of identifiers': 'expected-identifiers',
  'expected a list of identities': 'expected-identities',
  'expected a list of paths': 'expected-paths',
  'no readable front matter': 'no-front-matter',
  'no id': 'no-id',
};

/** Reasons ending with a value taken from the file. */
const PREFIXES: readonly (readonly [prefix: string, code: string])[] = [
  ['expected one of: ', 'expected-one-of'],
  ['duplicate id ', 'duplicate-id'],
  ['cannot be read: ', 'cannot-be-read'],
];

export interface ReasonCode {
  readonly code: string;
  readonly value?: string;
}

/** Null for a reason that is not in the table: it is then shown as written. */
export function reasonCode(reason: string): ReasonCode | null {
  const exact = REASON_CODES[reason];
  if (exact !== undefined) return { code: exact };
  for (const [prefix, code] of PREFIXES) {
    if (reason.startsWith(prefix)) return { code, value: reason.slice(prefix.length) };
  }
  return null;
}
