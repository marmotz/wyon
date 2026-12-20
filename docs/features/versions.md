# Versions of a text

Each text keeps a history. The number of versions kept is a global setting (10 by default, see [settings.md](settings.md) and [writing.md](writing.md)).

## 1. Save point (D72)

- While the author writes, they are editing the **next version**: it evolves continuously.
- A version is **recorded at the moment they leave the text**: going to another text, a sheet, or elsewhere in the application.
- Saving of the current content remains continuous (no loss, see [writing.md](writing.md)).

## 2. Version list (D73)

On a text, the author sees the existing versions:
- date and time of recording;
- **number of additions and deletions**, Git-like, to spot at a glance a version where a lot was removed or added.

A click on a version shows the **difference** between that version and the current one.

Two displays, at the author's choice (D80): **side by side** or **inline** in the same text. The difference is inspired by Git: a single differing word is highlighted, several words or sentences are shown as a block. The criterion is **clarity for the author**; the exact granularity (word, sentence, paragraph) will depend on the comparison tool chosen later.

## 3. Restore (D74)

On the difference screen, the author can:
- **take a change** from the old version and apply it to the current one;
- **edit the current version directly**, relying on what they see of the previous one.

So there is not only a "restore everything": restoring is fine-grained, passage by passage.
