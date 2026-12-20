# Word exchange and other formats

Topic 6 of the [technical plan](README.md). Originating needs: D25, D34, D36, D93, D94 ([../features/word-exchange.md](../features/word-exchange.md), [../features/export.md](../features/export.md)).

**Decisions: T21 to T25.** Prototype: `prototypes/word/` (Node, 20 tests pass, typecheck OK).

## Choice

- **Word export: `docx` 9.16.2 (MIT)** (T21). Writes real headings, real footnotes, bookmarks, custom properties, comments with replies and "resolved" state. Checked in its type definitions and by the prototype.
- **Import: direct reading of the .docx** with `jszip` (3.10.2, used under the MIT licence) and `fast-xml-parser` (5.12.1, MIT), custom code for insertions, deletions and comments (T22). `mammoth` discarded: it converts to HTML, a level unsuited to precise attachment of feedback; its handling of tracked changes was not checked.
- **Invisible anchors** (T23):
  - a **Word bookmark** `wyon_<text id>` on the title of each text (the identifier is encoded reversibly: letters, digits, underscores);
  - a **custom property** `WyonExportId` which identifies the export.
  - Hidden text discarded (visible when printing or with "show formatting marks", erasable by mistake).
- **Snapshot of each export** (T24) kept in `.exports/<export-id>/` (to be decided: a JSON file or readable files like versions, T10). Contains the exact text of each text, footnotes as `[^]`. Deletable by the author. Used to detect untracked changes.
- **Other formats** (T25), not prototyped: ePub with `epub-gen-memory` 1.1.2 (MIT, present on npm, untested); PDF by printing an HTML page through Electron (unverified); Markdown and plain text without a library.

## What the prototype does

**Export** (`export.ts`): sections and texts become hierarchical Word headings (level according to depth); paragraphs with the profile's font, size, first-line indent and line spacing; native footnotes; author notes never written (test on all XML files); comments of previous rounds with replies and status, anchored on their quoted passage.

**Import** (`import.ts`):
1. reads insertions, deletions and comments with author and date; a deletion followed by an insertion by the same author becomes a **replacement**;
2. lists the **authors** and their counts, for association with a person of the project (D93);
3. attaches each piece of feedback to its text **by bookmark**; a Word section heading without a bookmark ends the current text;
4. without a bookmark (text copied elsewhere): attachment by **identical paragraph**, then by **word similarity** (threshold 0.6); otherwise the feedback goes into the **unattached** list;
5. with the snapshot, compares each text with the received document (words, `diff` 9.0.0, BSD-3) and outputs the **untracked** differences as suggestions;
6. reads back comments, replies (`commentsExtended.xml`) and resolved state.

Checking the export identifier avoids comparing with a snapshot from another export.

## Results

| Case | Result |
|---|---|
| Tracked replacement, insertion, deletion by two authors | Found, right authors, right texts |
| Change spanning a footnote | Found |
| Comments by two authors | Quoted passage, text and author found |
| Text edited without tracking | "twenty" becomes "ten" suggested, attached to the right text |
| Bookmarks lost, identical paragraph | Attached (`text-match`) |
| Bookmarks lost and paragraph modified | Attached by similarity |
| New paragraph not found | In "unattached" |
| Re-export with replies and "resolved", then re-read | Thread and state found |
| 100,000-word book, 300 texts | Export 109 ms, import 106 ms (repetitive text, which compresses: the 24 KB size is not representative) |
| Opening in LibreOffice (command line) | The file re-read by a real word processor shows the text, the note marker and the tracked replacement |

**Defect found and fixed during tests:** a section heading without a bookmark was swallowed by the previous text, which produced false differences. A Word heading without a bookmark now ends the current text.

## Limits and unverified points

- **No test in Microsoft Word.** The reviewer is simulated: the XML of tracked changes and comments is written by hand based on what the library writes and what LibreOffice reads back. Files produced by Word itself (runs split differently, `w:rsid`, several identifier formats) are to be tested with real files.
- Tracked changes **in footnotes**: not read.
- Pure formatting changes (bold, italic): ignored, as provided by the functional design.
- **Titles of texts** changed without tracking are not compared.
- Maximum length of a bookmark name in Word: to be checked; very long identifiers could be refused.
- A paragraph added by the reviewer at the end of the text is attached to the last text of the document (previous bookmark): not always what the author wants.
- Word similarity: computation comparing each paragraph carrying feedback with all exported paragraphs; to be measured for very large books with much feedback without bookmarks.
- ePub, PDF and "standard manuscript" Word: not built.
- Generation of export identifiers and management of the `.exports/` folder: not done.
