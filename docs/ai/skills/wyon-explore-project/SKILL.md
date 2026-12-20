---
name: wyon-explore-project
description: Answer a question about a WYON story: a character, a place, an object, an event, the plot, what happens when.
---

# Find information in the project

This skill only reads the project. Do not edit any file.

Read [format.md](references/format.md) for the layout of the files.

1. Find the sheet in `fiches/*.md`: search its `title` and, for a character, every name and nickname under `identities`.
   File names are not reliable. Keep its `id`.
2. Follow the identifier: search it in the whole project. It appears in the `links` of other sheets, the `appearances`,
   the `characters` and `location` of texts, and the prose (`wyon:fiche/<id>`).
3. Read the texts where it appears, in the order of `plan.yaml`. Search the names too: the prose may mention it without a link.
4. For a question about the story as a whole, read `plan.yaml` and the `summary` of the sections and texts first.
5. Ignore `.versions/`, `.exports/`, `retours/` and `inbox/.trash/`: they hold old content.

Answer in the language of the author. Cite where each fact comes from (title of the text or sheet). Say when the
project does not tell, and never invent. Report two sources that contradict each other.
