# Rich text editor

Topic 4 of the [technical plan](README.md). Originating needs: D69 to D80 ([../features/writing.md](../features/writing.md), [../features/annotations.md](../features/annotations.md)).

**Decisions: T13 (Tiptap), T14 (typography), T15 (file syntaxes).**

## Choice

- **Tiptap 3.35.2** (MIT, ProseMirror engine) with **ngx-tiptap 15.0.0** (MIT, Angular 22 or later) and the official **`@tiptap/markdown`** extension (MIT). A code editor (CodeMirror) was discarded: it would show the Markdown symbols to the author.
- **Typography: the real characters are written into the file** (French quotation marks, non-breaking spaces, apostrophe, ellipsis, em dash). Indents, line spacing and justification stay in the profile, not in the file (D82).
- Tiptap's footnote and comment extensions: not retained (tied to a paid offering, licence not verified). WYON writes its own.

## Prototype

Angular application `prototypes/editor/`: a text of 30,000 words (175,000 characters, 76 notes, links, comments), Tiptap editor, notes displayed in a margin level with their reference, reading, writing and typing measurements. Built-in browser, a single run: order of magnitude.

### Syntaxes retained in the file (T15, provisional)

| Element | Syntax | Remark |
|---|---|---|
| Link to a sheet | `[Marie](wyon:fiche/ID)` | Ordinary Markdown link, readable everywhere |
| Note reference | `[^n1]` | Markdown footnote |
| Note definition | `[^n1]: {author todo} text` | After the text, in the order of references. The markers in braces carry the type (`author`, `review`) and the state (`todo`, `done`). Without a marker: footnote |
| Comment on a passage | `{==passage==}{>>comment<<}` | CriticMarkup |
| Dialogue | `— text` | Ordinary text |

Note definitions are **outside the editor**: they are read from the file, displayed in the margin and rewritten on save. A definition without a reference (orphan) is kept, nothing is lost (D23).

### Results

| Measurement | Result |
|---|---|
| File, editor, file round trip (30,000 words, 175,000 chars, notes, links, comments) | **Identical** |
| Same test at 100,000 words (583,000 characters) | Identical |
| Reading the Markdown into the editor | 52 ms (30,000 words), 82 ms (100,000 words) |
| Serialisation | 7 ms (30,000 words), 12 ms (100,000 words) |
| Margin computation (76 notes, 245 notes) | 1.7 ms, 3.6 ms |
| Typing, duration of a transaction in the middle of the text (median / 95th percentile / max) | 30,000 words: 2.3 to 2.7 / 4.1 to 4.2 / 6.5 to 7.5 ms. 100,000 words: 8.3 / 9.8 / 22 ms |
| Typography while typing, character by character | French quotation marks with non-breaking spaces, apostrophe, ellipsis, em dash: **validated** (automatic test and real typing) |

A 30,000-word text is already very long for a chapter; the possible discomfort threshold is therefore well beyond normal use.

### Pitfalls and limits

- **Text pasted or dictated in one go** (paste, dictation, assisted input): no typography rule applies, as in most editors. Hence a "reapply the typography profile" command to plan (consequence of T14). For tests, type character by character.
- The editor must be created with an element (even detached) for ngx-tiptap to attach it; without it, the view does not exist.
- linkifyjs warning: the `wyon:` scheme is not declared at initialisation. This does not affect link reading, only the automatic detection of typed addresses. To be fixed by declaring the scheme before first use.
- In tests under jsdom, the margin is not computed (no layout engine); it is only verified in the browser.
- Not tested: undo and redo with notes, input method (IME) typing, multi-paragraph notes (the prototype reads one definition per line), tables, several open texts, real fonts, keyboard accessibility of the margin, selection over several marks.
- Not built: the complete margin (icons, states, bubbles, list per text), the commands (palette, configurable shortcuts), the version diff.

## Consequences

- The [file specification](file-format.md) integrates these syntaxes (provisional, to be validated in use).
- A **single command registry** must connect palette, shortcuts and menus (D64, D83); Tiptap provides the editing commands, WYON the registry.
