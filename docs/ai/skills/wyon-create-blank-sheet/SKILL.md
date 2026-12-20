---
name: wyon-create-blank-sheet
description: Create a blank WYON sheet (character, place, object, ...) that WYON recognises, then fill it.
---

# Create a blank sheet

Inputs: the type (`character`, `place`, `object`, `organization`, `event`, `idea`, `environment`, `documentation`) and a title.

1. Read [format.md](references/format.md), sections "Identifiers" and "Sheets".
2. Make a new identifier: 12 random characters among `0123456789abcdefghjkmnpqrstvwxyz`; search the project
   folder to be sure it is not used anywhere.
3. Copy the template of the type from [templates/](references/templates/) to `fiches/<slug-of-title>.md`
   (lower case, no accents, words separated by `-`; add a number if the name is taken).
4. Replace `REPLACE_WITH_NEW_ID` with the new identifier and `TITLE` with the title.
5. Fill only the fields you know (names in the table of the type in [format.md](references/format.md)); leave the others out
   rather than writing empty values. Put free text in the body, after the second `---`.
6. Do not add links here: use the wyon-create-link skill, which writes both sides.

Check: the file starts with `---`, has `id` and `type`, and the identifier appears in no other file.

Finally, run the wyon-check-files skill on the new sheet. Fix every problem your change introduced, run it again
until none is left, and tell the author about the problems that were already there without fixing them.
