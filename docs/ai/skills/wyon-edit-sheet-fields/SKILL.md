---
name: wyon-edit-sheet-fields
description: Change the fields, status, tags or text of an existing WYON sheet without losing anything.
---

# Edit the fields of a sheet

1. Find the sheet by its `title` or `id` in the headers of `fiches/*.md` (not by file name).
2. Read the whole file. Note every header key, including those you do not know.
3. Change only what was asked:
   - a field: use the exact key of the type from [format.md](references/format.md); respect its value kind (a date is
     `YYYY`, `YYYY-MM` or `YYYY-MM-DD`; a reference is an identifier, never a name);
   - the status: an identifier from the author's list (`todo`, `done` unless they defined others);
   - the body: keep the Markdown conventions of [format.md](references/format.md).
4. Keep `id`, `links` and `appearances` as they are, and every unknown key.
5. To refer to another sheet or text, search its identifier; if it does not exist, say so instead of inventing one.
6. If you change the type, keep all values: WYON flags the ones the new type does not know.

Check: the header is still valid YAML between two `---` lines; `id` is unchanged.

Finally, run the wyon-check-files skill on the changed sheet. Fix every problem your change introduced, run it again
until none is left, and tell the author about the problems that were already there without fixing them.
