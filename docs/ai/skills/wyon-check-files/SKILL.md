---
name: wyon-check-files
description: List the inconsistencies of the files of a WYON project (broken links, duplicate identifiers, invalid values), as the application does. Use it after creating or changing a file.
---

# Check the files

This skill only reads the project. Do not edit any file. It reports the same problems as WYON when it opens a project.

Read [format.md](references/format.md) for the layout, the keys and the value kinds.

1. Choose the scope: the whole project, or the files given. For given files, also read every file they point at
   or that points at them (search their identifiers), and report only the problems that involve them.
2. Collect the identifiers of `fiches/*.md`, `textes/*.md`, `plan.yaml`, `inbox/*.md` and `inbox/.trash/*.md`.
   Use a search or a script rather than your memory of the files.
3. Look for every problem of this table.

| Problem | What to look for |
|---|---|
| `unreadable-file` | a `.md` file of `fiches/` or `textes/` without a header of valid YAML between two `---` lines, or without `id` |
| `duplicate-id` | the same `id` used by two entities (sheets, texts, sections of the plan, notes of `inbox/` and its trash) |
| `format-newer` | `format` in `wyon.yaml` greater than 2 |
| `unknown-type` | a sheet `type` that is not in the list of sheet types (an empty type is allowed) |
| `unknown-field` | a header key that is not a common key nor a field of the sheet type, or not a key of a text |
| `invalid-value` | a value of the wrong kind: a bad date, a list where a string is expected or the reverse, a value outside the listed ones |
| `broken-link` | a `links` entry whose `to` is no existing sheet |
| `broken-reference` | an identifier in a field, `appearances`, `location`, `characters`, `after`, `before` or `same-time` that does not exist, or is not of the expected kind (sheet or text) |
| `missing-reverse` | sheet A links to sheet B but B does not link to A |
| `self-link` | a sheet linked to itself |
| `duplicate-link` | the same `to` twice in the `links` of a sheet |
| `order-conflict` | the `after`, `before` and `same-time` relations form a cycle, or contradict the dates of the elements |
| `order-missing-reverse` | an order relation written on one side only (`after` answers `before`, `same-time` answers `same-time`) |
| `order-self-reference` | an element ordered relative to itself |
| `plan-unknown-text` | a `text:` of `plan.yaml` without a text file |
| `plan-duplicate-node` | the same identifier twice in `plan.yaml` |

4. Report one line per problem: the kind, the file, the key, and what is wrong, naming elements by their title.
   An `unreadable-file` or a `duplicate-id` is an error, the rest are warnings. If there is none, say so.
