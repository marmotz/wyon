# Project file format

A project is a folder of plain text files. Only `.md` (prose) and `.yaml` (structure) are used.
The project is recognised by the file `wyon.yaml` at its root.

```
my-novel/
  wyon.yaml        project marker: format, title, language of the work
  plan.yaml        the tree of sections and texts; its order is the reading order
  carte.yaml       positions of the cards on the link map (optional)
  progress.yaml    goals and writing log (do not edit)
  textes/          one .md file per text (chapter, scene)
    .versions/     history snapshots (do not edit)
  fiches/          one .md file per sheet (character, place, ...)
  inbox/           internal buffer of the quick capture (do not add files here)
    .trash/        old thrown-away notes (do not edit)
  retours/ .exports/ medias/   Word feedback, export snapshots, media files (do not edit the first two)
```

File names are free (they are slugs of the title by default) and may change: **identifiers**, not file names,
identify things. Never rely on a file name to find an entity; read the `id` in the header.

## Identifiers

Every entity (sheet, text, section, note) has an `id`: 12 characters among
`0123456789abcdefghjkmnpqrstvwxyz`, random (for example `02631hz307xj`). To make a new one, draw 12 random
characters of that alphabet and check that it appears nowhere in the project (search for it).
All links and references use the identifier.

## Header and body

Sheets, texts and notes are Markdown files with a YAML header between two `---` lines, then the body:

```markdown
---
id: 02631hz307xj
type: character
title: Marie
---
Free text of the sheet, in Markdown.
```

Keys the application does not know are kept untouched when it rewrites the file: you may add your own,
and you must not remove others'.

## wyon.yaml

```yaml
format: 2
title: My novel
language: fr        # language of the work: fr, en-GB, en-US
```

## Sheets (`fiches/*.md`)

Common header keys: `id` (required), `type`, `title`, `status` (an identifier from the project's statuses, listed with a colour in `wyon.yaml`;
`todo` and `done` by default), `tags` (list of strings), `links`, `appearances`, then the fields of the type.
Every field is optional: an incomplete sheet is normal.

Sheet types:

- `character`: a person of the story
- `place`: a place
- `object`: an object
- `organization`: a group, institution or family
- `event`: an event (can be placed in the chronology)
- `idea`: a loose idea with no particular structure
- `environment`: the setting rules of a world (magic system, climate, technology)
- `documentation`: a source or research note

Fields by type. Write a field only when you have a value; the keys below are the exact names.

### `character`

| Field | Value | Checked for consistency |
|---|---|---|
| `identities` | list of `{firstName, lastName, context, nicknames: [{name, context}]}`, every key optional |  |
| `role` | free text (YAML string) |  |
| `goals` | free text (YAML string) |  |
| `occupation` | free text (YAML string) |  |
| `personality` | free text (YAML string) |  |
| `fears` | free text (YAML string) |  |
| `age` | free text (YAML string) | yes |
| `birthDate` | partial date `YYYY`, `YYYY-MM` or `YYYY-MM-DD` (a negative year is allowed), written as a YAML string | yes |
| `deathDate` | partial date `YYYY`, `YYYY-MM` or `YYYY-MM-DD` (a negative year is allowed), written as a YAML string | yes |
| `height` | free text (YAML string) | yes |
| `eyes` | free text (YAML string) | yes |
| `hair` | free text (YAML string) | yes |
| `backstory` | free text (YAML string) |  |
| `distinguishingMarks` | free text (YAML string) | yes |

### `place`

| Field | Value | Checked for consistency |
|---|---|---|
| `placeType` | free text (YAML string) |  |
| `parent` | identifier of one sheet |  |
| `description` | free text (YAML string) | yes |
| `sizeAndAspect` | free text (YAML string) | yes |
| `mood` | free text (YAML string) |  |
| `landmarks` | free text (YAML string) | yes |
| `history` | free text (YAML string) |  |

### `object`

| Field | Value | Checked for consistency |
|---|---|---|
| `description` | free text (YAML string) | yes |
| `history` | free text (YAML string) |  |
| `currentOwner` | identifier of one sheet | yes |
| `powers` | free text (YAML string) |  |
| `plotImportance` | free text (YAML string) |  |

### `organization`

| Field | Value | Checked for consistency |
|---|---|---|
| `members` | YAML list of sheet identifiers |  |
| `allies` | YAML list of sheet identifiers |  |
| `enemies` | YAML list of sheet identifiers |  |
| `hierarchy` | free text (YAML string) |  |
| `places` | YAML list of sheet identifiers |  |
| `history` | free text (YAML string) |  |
| `purpose` | free text (YAML string) |  |

### `event`

| Field | Value | Checked for consistency |
|---|---|---|
| `date` | partial date `YYYY`, `YYYY-MM` or `YYYY-MM-DD` (a negative year is allowed), written as a YAML string | yes |
| `same-time` | YAML list of identifiers of sheets or texts | yes |
| `before` | YAML list of identifiers of sheets or texts | yes |
| `after` | YAML list of identifiers of sheets or texts | yes |
| `place` | identifier of one sheet | yes |
| `characters` | YAML list of sheet identifiers |  |
| `causes` | free text (YAML string) |  |
| `consequences` | free text (YAML string) |  |

### `idea`

_No suggested field: only the common header and the Markdown body._

### `environment`

| Field | Value | Checked for consistency |
|---|---|---|
| `nature` | free text (YAML string) |  |
| `description` | free text (YAML string) |  |
| `rules` | free text (YAML string) | yes |
| `dependents` | YAML list of sheet identifiers |  |

### `documentation`

| Field | Value | Checked for consistency |
|---|---|---|
| `docType` | one value among the listed ones: `source`, `reference`, `research` |  |
| `summary` | free text (YAML string) |  |
| `provenance` | free text (YAML string) |  |
| `media` | YAML list of project-relative file paths (for example `medias/map.png`) |  |
| `related` | YAML list of sheet identifiers |  |

### Links

```yaml
links:
  - to: p0ej9y9526xp        # identifier of the other sheet
    label: sister of        # optional, the label seen from THIS sheet
```

**A link is written in both sheets.** Each sheet has its own label (the other one may say "brother of").
A link declared on one side only is still understood, but is reported and needs repairing.

### Appearances

```yaml
appearances:
  - text: myg0q7xfvajf          # identifier of a text where the sheet appears
  - text: 670xs07bjg52
    planned: true               # planned, not yet written
```

## Texts (`textes/*.md`)

```markdown
---
id: myg0q7xfvajf
title: The storm
label: chapter 1          # free label (part, chapter, scene)
status: todo
summary: One line.
objective: What this text brings to the story.
stakes: What opposes.
location: j4j8ty7xadfq     # identifier of a place sheet
characters: [02631hz307xj]  # identifiers of the sheets of the characters present
tags: []
date: 2024-03-01            # date in the story, YYYY, YYYY-MM or YYYY-MM-DD
after: []                   # identifiers of events or texts that come before (written on both sides)
before: []
same-time: []
---
Il dit « Viens » et sourit…

Second paragraph.
```

Only `id` is required. A text file is **not** in the reading order until it is listed in `plan.yaml`
(it then shows as "unplaced").

### Prose conventions

- Typography is written for real, following the language of the project (French: « » with non-breaking
  spaces, ` ?` ` !` ` ;` ` :` with a non-breaking space, ’ for apostrophes, …, — for dialogue).
- Link to a sheet: `[Marie](wyon:fiche/02631hz307xj)`.
- Footnote call `[^n1]`, its definition after the text: `[^n1]: footnote text`. Author and review notes:
  `[^n2]: {author todo} text`.
- Comment on a passage (CriticMarkup): `{==passage==}{>>comment<<}`.
- Do not use HTML.

## plan.yaml

```yaml
version: 1
items:
  - section: fz3brpwmp0wv       # a section: nests without limit
    title: Part 1
    label: part                 # optional
    summary: Optional.
    items:
      - text: myg0q7xfvajf      # a text, by identifier
      - text: 670xs07bjg52
  - text: 9cc0d1e2f3g4          # a text outside any section
```

The depth-first order of this file is the narrative (reading) order. A text may appear once. Every
`text:` must be the identifier of an existing file in `textes/`.

## Inbox (`inbox/*.md`)

`inbox/` is the buffer the quick capture writes into while the author types; it is not a place to drop notes.
To hand the author an idea, create an `idea` sheet in `fiches/` (see the wyon-create-blank-sheet skill and
[templates/idea.md](templates/idea.md)). A note found in `inbox/` when a project opens is turned into an idea
sheet automatically.

## Tolerance and consistency check

WYON reads everything it can and loses nothing. When it opens a project it checks and reports, without blocking:
unreadable file, duplicate identifier, unknown type or field, invalid value (a bad date), link to a missing sheet,
link written on one side only, sheet linked to itself, duplicated link, text missing from the plan or plan entry
without file, contradictory chronology. Do not try to hide these: fix what you broke, leave the rest.

## Rules for an AI that edits files

1. Read the target file and the files that reference it before changing anything.
2. Keep the header keys you do not know, and the order of the others.
3. Write YAML lists and strings as shown above; quote a string that contains `:` or starts with a special character.
4. When you change a link or a chronology relation (`after`, `before`, `same-time`), change both files.
5. Never rename an identifier. Renaming a file is allowed but useless.
6. Do not touch `.versions/`, `.exports/`, `retours/`, `progress.yaml`.
