# Project file format

Topic 3 of the [technical plan](README.md). Originating needs: [../features/storage-and-sync.md](../features/storage-and-sync.md), D14, D22, D23, D72 to D74.

**Decisions: T8 to T12, syntaxes specified by T15** (see [editor.md](editor.md)) (see [decisions.md](decisions.md)).

## Principles

- A project is a **folder** of text files that the author owns (T8).
- **Known file types only**: `.md` for prose, `.yaml` for structure. No WYON-specific extension (T8).
- **One file per entity** (text, sheet, capture note): readable, comparable, mergeable later (D21).
- **Tolerant reading** (D23): unknown keys are kept on rewrite; a broken link becomes a warning of the consistency check (D55), never a blocking error.
- No dependency on Git (T10). The author can use one, the layout lends itself to it.

## Layout

```
mon-roman/
  wyon.yaml            project marker: title, language, format version, profiles
  plan.yaml            sections, chronological and narrative order
  carte.yaml           card positions (and saved filters)
  textes/
    chapitre-1.md      a Text: YAML header + prose
    .versions/
      <id-du-texte>/
        2026-12-15T10-42-07.md
  fiches/
    marie.md           a sheet: fields in the header, body in prose
    .versions/ ...     if sheet versioning is retained (to be decided)
  inbox/               capture notes
  progress.yaml        goals, display and writing log per day (see ../features/progress.md)
  retours/             one YAML file per imported annotated Word file: feedback, statuses, replies
  .exports/            snapshot of each Word export (T24), see word-exchange.md
    <id-export>.yaml   manifest: date, recipients, list of texts
    <id-export>/       one .md file per text (title, then one paragraph per block)
  medias/              images, sounds, videos
```

The project is recognised by the presence of `wyon.yaml` at the root (T9). It also carries the format version number, to migrate an old project, and **a copy of the typography profile used** (T32, see [typography-and-languages.md](typography-and-languages.md)).

## File contents

- **Text or sheet (`.md`)**: a YAML header (identifier, type, fields, status) then the prose. Example of principle, to be refined:

```markdown
---
id: 01JABCDEF
type: character
status: todo
identities:
  - name: Marie
---
Corps libre de la fiche.
```

- **Stable identifiers** (T12): each entity has an identifier in its header. Links (sheet to sheet, text to sheet, map, plan) point to the identifier. Renaming or moving a file therefore breaks nothing.
- **Notes, comments, linked passages**: inline markers in the prose, in existing syntaxes (footnotes `[^n]`, CriticMarkup comments `{>> <<}`). The state of a note (for example "resolved", D79) is carried by its identifier.
- **`plan.yaml`** (T11): the only file that carries the order of texts and the section hierarchy. The order is isolated in this file so that it can be split per section later if co-writing creates too many conflicts.
- **Media**: copied into `medias/`, referenced by a relative path from the sheets.

## Versions (T10)

- A version is a **complete, readable snapshot** of the file, saved when the author leaves the text (D72).
- It is stored in `.versions/<text identifier>/` **next to the versioned file**. The folder is named by the identifier, not by the file name: renaming the text keeps the history.
- The versioned content is the **prose** of the text (body of the file, notes included), without the header: restoring a block touches neither links nor status.
- Ten versions kept per text, without a duration limit (functional decision); the number is the global setting `versionsKept` (0 = all). The list, the number of additions and deletions, and the difference are computed on read (D73, D74), nothing extra is stored.

## To be specified in a later pass

- Choice of identity in a sheet link (D70): the `wyon:fiche/ID` syntax to be extended.
- Multi-paragraph notes (the prototype reads one definition per line).
- Representation of appearances entered by hand (D56).
- Header fields of links (`links`) and of the chronology (`date`, `after`, `before`, `same-time`): provisional forms in [map-and-timelines.md](map-and-timelines.md), written in both files concerned (T16, T17).
- Identifier format (short and readable, or ULID).
- Who versions sheets (only texts for now).
- Files of the `inbox/` folder (D91, D92, D99): a simple buffer for quick capture; remaining notes become idea sheets on opening.
- Format documentation and skills for an external AI (D22, D29): produced from this specification.

## Settings outside the project

- **Global settings** (interface language, versions kept, statuses, shortcuts, start-up, recent projects): `settings.yaml` in the application data folder, read and written by `AppService` through a `ProjectStore` port that the shell implements.
- **Global typography profiles**: `profiles/<id>.yaml` in the same folder; the project embeds a copy in `wyon.yaml`.
- **Project settings**: `wyon.yaml` (`language`, `footnotes`: `page`, `chapter-end` or `book-end`, `author`, `typographyProfile`).
