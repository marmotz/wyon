# Languages and typography profiles

Topic 8 of the [technical plan](README.md). Originating needs: D46, D77, D82, D86, D87, D90 ([../features/localization.md](../features/localization.md), [../features/typography-profiles.md](../features/typography-profiles.md)).

**Decisions: T30 to T33.** Prototypes: `prototypes/typography/` (Node, 30 tests) and `prototypes/link-map/src/app/i18n.spec.ts` (Angular, 4 tests).

## Choice

- **Interface language: Transloco 8.4.1 (MIT)** (T30), with `@jsverse/transloco-messageformat` 8.4.1 (MIT) for plurals. One JSON file per language, loaded on demand, change **without reload**. Angular `$localize` discarded: its documentation says it does not change language without reloading the page.
- **Language pack** (T31): a `languages/<code>/` folder containing `language.yaml` (code, name, usages), `ui.json` (interface) and `profile.yaml` (starting profile). Later: word lists for the writing aids. Adding a language = adding a folder. Starting codes: `fr`, `en-GB`, `en-US`.
- **Profile** (T32): a YAML file in two parts (D86): `text` (text rules) and `layout` (export layout). Global profiles live in the application configuration folder. **The project embeds its own copy** in `wyon.yaml`: it remains portable and readable on its own, and changing a global profile does not change an existing work. Commands to plan: "save as global profile", "update from the global profile".
- **Rule engine** (T33): `applyTextRules(text, profile)`, a pure and idempotent function. It serves the "reapply the profile" command (T14) and, called on the current paragraph after each character, typing.

## Profile format

Spaces are written by name (`none`, `space`, `nbsp`, `narrow-nbsp`), readable in the file. Excerpt of the French profile:

```yaml
id: fr-novel
name: Français, roman
language: fr
text:
  quotes: { open: "«", close: "»" }
  nestedQuotes: { open: "“", close: "”" }
  spaceInsideQuotes: nbsp
  apostrophe: "’"
  ellipsis: "…"
  dialogueDash: { char: "—", spaceAfter: nbsp }
  asideDash: "–"
  highPunctuation: { chars: "?!:;", space: nbsp }
layout: { font: Times New Roman, size: 24, firstLineIndentTwips: 567, lineTwips: 480, justified: true, hyphenation: true, paragraphSpacingTwips: 0 }
```

**Tolerant** reading (T12): an invalid value falls back to the default and produces a warning; broken YAML or a list instead of an object does not crash; unknown keys are kept on rewrite. A write then read round trip gives the same profile.

## Engine rules

In order: ellipsis; dialogue dash at the start of a line; straight quotes to the profile's quotation marks, with their spaces; apostrophes; aside dash (hyphen surrounded by spaces); fixed space before high punctuation.

- Direction of a straight quote: opening after a line start, a space, a parenthesis or a dash, closing otherwise. The straight single quote is treated as the main quotation mark in British English, as the nested mark in American English, and as an apostrophe in French.
- French high punctuation: the fixed space is added before `? ! : ;`, except in a time (`12:30`), a colon stuck to a letter (`Note:texte`), an emoticon (`:)`), at the start of a line.
- **Protected zones**, never modified: YAML header, code blocks and fragments, addresses, link targets (including `wyon:fiche/…`), note references and definitions (label and flags), comment markers `{== ==}{>> <<}`, HTML tags. The text inside a comment or a note remains normal text.
- A plain hyphen at the start of a line is **never** converted: it is the Markdown list marker. Only `--`, `—` and `–` at the start of a line become the dialogue dash.

## Checks

| Case | Result |
|---|---|
| French, British English and American English rules (quotation marks, apostrophes, ellipsis, high punctuation, dashes) | Match the expectations written in the tests |
| Protected zones (header, code, URL, `wyon:` link, notes, comments) | Intact |
| Idempotence: examples, plus 3000 random texts of tricky characters, for 3 profiles | Applying twice gives the same result |
| No letter or digit lost or added (2000 random texts) | Verified |
| Typing character by character compared with application to the whole text | Identical on the examples; the quotation mark opens as soon as it is typed |
| A 424-character paragraph | 0.03 ms |
| 100,000 words (578 KB), "reapply the profile" command | 71 ms |
| Language packs: finding the three languages, **adding a German language by a mere folder**, ignoring a broken pack with the reason, missing folder | Verified |
| Transloco with Angular 22.3.3: default language, **hot change without recreating the component**, lazy loading, plurals in French (0, 1, 2) and in English | Verified (TestBed tests) |

**Defects found and fixed during tests:** two rules of which one produced the input of the other (not idempotent) were reordered, and the aside dash now keeps the original spaces so as not to overwrite a non-breaking space; a quadratic loop took 4285 ms on 100,000 words, 71 ms after the fix.

## Limits and unverified

- **The rules come from research** ([../research/typography-and-fonts.md](../research/typography-and-fonts.md), blog and guide sources): **to be confirmed against a typographic reference** before delivery (D90). Not settled: non-breaking space or thin non-breaking space before `? ! ;` (the profile allows it, the starting value is the ordinary non-breaking space).
- **Nested quotation marks**: only the straight single quote in English is handled. Straight quotes nested inside French quotation marks are not converted to `“ ”`.
- **Leading apostrophes**: `rock 'n' roll` gives a wrong opening; `'tis` in French is correct by chance.
- **American English**: punctuation placed before the closing quotation mark is an editorial convention, not applied automatically.
- **Typing**: the ambiguity is that of the next character, unknown while typing. `Note:texte` typed character by character receives the space at the time of the `:`, unlike application to the whole text.
- **Integration in Tiptap**: not done. The function works on text; it remains to call it from an input rule and to replace the paragraph without breaking the undo history.
- **Text inside inline marks** (bold, italic): not tested.
- **Layout**: only Word is connected (topic 6); ePub and PDF are not.
- **Languages with non-Latin scripts or right-to-left reading**: not studied.
- **Interface language file**: the real loader (`ui.json` from disk in Electron) is not connected; the test uses an in-memory loader.
- Licence of `yaml` 2.9.1: ISC (permissive).
