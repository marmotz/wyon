# Changesets

Every change adds one file in this directory. A release gathers them into `changelog.toml`,
`CHANGELOG.md`, `CHANGELOG.fr.md` and the journal shown in the application.

```bash
node scripts/changeset.mjs add
```

Without a terminal:

```bash
node scripts/changeset.mjs add --type fix --message "Fix the export" --fr "Corrige l'export"
```

When the change has no effect for the users (internal documentation, CI, refactoring):

```bash
node scripts/changeset.mjs add --type none
```

## Format

```toml
type = "feature"

en = """
Add the timeline view.
"""

fr = """
Ajout de la vue chronologique.
"""
```

`en` and `fr` are both required, except for the type `none`. Write for the users. Paragraphs,
lists, bold and inline code are allowed; headings, quotes, images, code blocks and HTML are not.

## Types and version

| Type | Next version |
|------|--------------|
| `breaking`, `removed` | major (minor before `1.0.0`) |
| `feature` | minor |
| `deprecated`, `change`, `performance`, `security`, `fix` | patch |
| `none` | not listed in the changelog |

## Commands

| Command | Effect |
|---------|--------|
| `add` | create a changeset |
| `check --base <ref>` | fail when no changeset was added since `<ref>` (run by the CI) |
| `release [--as <X.Y.Z>] [--dry-run]` | write the version and the changelogs, delete the changesets |
| `render` | regenerate the changelogs after an edit of `changelog.toml` |
| `notes <X.Y.Z>` | print the changelog of a version |
