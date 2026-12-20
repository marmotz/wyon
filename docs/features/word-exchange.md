# Word exchange: export and import in detail

First collaborative brick (D26). Context: [collaboration.md](collaboration.md) and [../research/editor-workflow-market.md](../research/editor-workflow-market.md). Validated in broad outline (D93), except the point "text edited without tracked changes", to be confirmed.

## Export to Word

- **Scope**: the whole work or a selection of sections and texts (see [export.md](export.md)).
- **Formatting**: that of the chosen typography and layout profile ([typography-profiles.md](typography-profiles.md)).
- **Structure**: sections become real **Word headings** (hierarchical levels), text becomes paragraphs, footnotes become **real Word footnotes**.
- **Author notes**: not exported (D71).
- **Previous feedback**: for the targeted people, the comments and the author's replies are included in the document (D36).
- **Invisible anchors**: each text is marked with an invisible anchor that the editor does not need to know about. This is what makes it possible to **attach each piece of feedback to the right text on import**. It also records the exported version, to detect changes made since.

## Import of an annotated Word file

1. The author chooses the Word file.
2. **One file can contain the annotations of several people** (D93). WYON spots the **author names** present in the Word file and offers, for each, to associate it with a **person of the project** (reviewer, editor, etc.) or to create one (D36, D45). The feedback is then automatically separated by person.
3. WYON reads **tracked changes** (additions, deletions, replacements) and **comments**.
4. Each piece of feedback is attached to its text thanks to the anchors; if the anchors are missing (the text was copied into another document), WYON finds the passage by text comparison.
5. Feedback it cannot attach goes into an **"unattached"** list, which the author places by hand.

## Text edited without tracked changes (to be confirmed)

If a reviewer has edited the text **without turning on tracked changes**, WYON **compares** the received document with the exported version and shows the differences as suggestions. Nothing is lost.

## Processing in WYON

In the **Feedback** area (see [../ux/screens.md](../ux/screens.md)): for each piece of feedback, accept, refuse, modify, reply (D36). The passage concerned stays visible even if the text has changed since the export (D34).

- **Accepting a change** applies it to the text. A **version is recorded just before** (see [versions.md](versions.md)): acceptance is always reversible.
- List filterable by person, type (change, comment) and status (open, accepted, refused, resolved).

## Re-export

When re-exporting for the same person, their previous feedback and the author's replies are included, with their status, so that they see what was accepted or refused.

## Out of scope at first

- Pure formatting changes (bold, italic, font) made by the reviewer: ignored or reported, not imported as suggestions.
- Formats other than .docx.
