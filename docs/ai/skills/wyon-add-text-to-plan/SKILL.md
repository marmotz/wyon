---
name: wyon-add-text-to-plan
description: Add a text (chapter, scene) or a section to the WYON plan.
---

# Add a text or a section to the plan

Create a text:

1. Make a new identifier (see wyon-create-blank-sheet, step 2).
2. Write `textes/<slug-of-title>.md` with a header holding at least `id` and `title`, then the prose
   (see "Texts" and "Prose conventions" in [format.md](references/format.md)).
3. Add `- text: <id>` to `plan.yaml`, in the `items` of the section where it belongs, at the right position:
   the order of the file is the reading order.

Create a section: add `- section: <new id>` with a `title` and an `items` list (possibly empty) at the
right place of `plan.yaml`.

Check: every `text:` of the plan has a file; no text appears twice; `plan.yaml` is still valid YAML.
A text file that is not listed in the plan is not lost: WYON shows it as unplaced.

Finally, run the wyon-check-files skill on the new text and `plan.yaml`. Fix every problem your change introduced, run it again
until none is left, and tell the author about the problems that were already there without fixing them.
