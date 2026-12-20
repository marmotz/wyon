# Versions and text comparison

Topic 7 of the [technical plan](README.md). Originating needs: D72 to D74, D80 ([../features/versions.md](../features/versions.md)). Storage is set by T10 ([file-format.md](file-format.md)).

**Decisions: T26 to T29.** Prototype: `prototypes/versions/` (Node, 21 tests pass, typecheck OK).

## Choice

- **Two-level computation** (T26): `diff` 9.0.0 library (BSD-3). First the lines (`diffArrays`), then the words (`diffWordsWithSpace`) only in the modified paragraphs. The comparison is on the **Markdown text of the file**, notes and comments included.
- **Readable blocks** (T27): two changes separated by at most 3 unchanged words (adjustable) are merged into one block, unless a blank line separates them. Each block carries its position in the current text, the old passage and the new one.
- **Counters** (T27): additions and deletions in **words**, between the version and the current text (D73). Computed on read, nothing is stored.
- **Restore by block** (T28): taking a block replaces the current passage with the old one. The screen recomputes the difference after each take, so positions stay correct. Taking all blocks restores the old text identically.
- **Display** (T29): side by side and inline come from the same blocks; rendered as a read-only HTML page, not in the Tiptap editor (no free comparison extension verified). After taking a block, the Markdown content is reloaded into the editor (round-trip identity is verified, see [editor.md](editor.md)).

## What the prototype does

- `saveVersion`: writes the snapshot `.versions/<text id>/<timestamp>.md` next to the file; **creates nothing** if the content is identical to the last version; loses no version if two saves fall within the same millisecond; prunes to the 10 most recent (adjustable number, 0 = unlimited, D30).
- `listVersions`: most recent first, with date and counters.
- `compareWithCurrent`, `diffHunks`, `applyHunk`: see above.

## Measurements (synthetic texts, random words)

| Text | Counters of one version | Blocks | List of 10 versions |
|---|---|---|---|
| 30,000 words, 2% of paragraphs modified | 4 ms | 4 ms (68 blocks) | 42 ms |
| 100,000 words, 2% | 6 ms | 10 ms (125 blocks) | 63 ms |
| 100,000 words, 20% | 28 ms | 33 ms (1090 blocks) | 278 ms |

Taking a block: less than 0.1 ms. Without the first level (word-only difference), 20% change cost 930 ms per version.

## Checks

- Identical text: no block, counters at zero.
- Block merging: gaps of 0, 3 and 20 words give 3, 2 and 1 blocks on a controlled case; a blank line prevents merging.
- Additions only, deletions only, empty text, no final line break.
- Markdown marks (`[^id]`, `{==..==}{>>..<<}`, `{flags}`) treated as ordinary words, exact restore.
- **Property test**: 60 random texts, 3 merge gaps, taking all blocks one by one: the old text comes back exactly.
- Disk: readable snapshot, no duplicate, pruning to 10 and to a configured number, unlimited, two simultaneous saves, text without history.

**Defect found and fixed during tests:** the word difference ignored spaces (`diffWords`), which left extra spaces after restore; `diffWordsWithSpace` makes restore exact.

## Limits and not done

- **No screen**: neither the list, nor the side-by-side or inline display, nor the block-taking buttons. Only the logic is prototyped.
- **Real texts**: measurements made on words drawn at random; real texts (repeated sentences, long rewritten paragraphs) may behave differently.
- **Markdown marks in the display**: the author will see `[^id]` or `{>>` in the blocks. To be judged on a real screen; a rendering that hides these marks remains possible.
- **Splitting finer than the word** (characters of a modified word): not done; a modified word is one block.
- **Moving a paragraph**: seen as a deletion and an addition, not as a move.
- **When exactly to save** (changing text, sheet, closing the application): to be connected to the application; the prototype provides the function to call.
- **Sheet versions**: still not decided (see `file-format.md`).
