import type { ProblemKind } from './consistency';
import { SHEET_FIELDS, SHEET_TYPES, type FieldDef, type FieldKind, type SheetType } from './sheet-types';
import { serializeSheet, type Sheet } from './sheet';
import { FORMAT_VERSION } from './meta';

/**
 * Documentation of the project file format and skills for an external AI (docs/features/ai-integration.md).
 * WYON has no AI and no server: the author runs the AI of their choice, which reads these files and edits
 * the project folder directly. Everything here is generated from the same definitions the application uses
 * (sheet types, fields), so the documentation cannot drift from the code: a test compares the committed
 * `docs/ai/` folder with this output.
 */

/** Placeholder that templates use where an AI must write a fresh identifier. */
export const NEW_ID_PLACEHOLDER = 'REPLACE_WITH_NEW_ID';

const KIND_HELP: Record<FieldKind, string> = {
  text: 'free text (YAML string)',
  date: 'partial date `YYYY`, `YYYY-MM` or `YYYY-MM-DD` (a negative year is allowed), written as a YAML string',
  sheet: 'identifier of one sheet',
  sheets: 'YAML list of sheet identifiers',
  'text-ref': 'identifier of one text',
  texts: 'YAML list of text identifiers',
  entities: 'YAML list of identifiers of sheets or texts',
  enum: 'one value among the listed ones',
  identities: 'list of `{firstName, lastName, context, nicknames: [{name, context}]}`, every key optional',
  paths: 'YAML list of project-relative file paths (for example `medias/map.png`)',
};

const TYPE_LABELS: Record<SheetType, string> = {
  character: 'a person of the story',
  place: 'a place',
  object: 'an object',
  organization: 'a group, institution or family',
  event: 'an event (can be placed in the chronology)',
  idea: 'a loose idea with no particular structure',
  environment: 'the setting rules of a world (magic system, climate, technology)',
  documentation: 'a source or research note',
};

function fieldRows(type: SheetType): string {
  const fields = SHEET_FIELDS[type];
  if (fields.length === 0) {
    return '_No suggested field: only the common header and the Markdown body._\n';
  }
  const rows = fields.map((f: FieldDef) => {
    const what = f.kind === 'enum' ? `${KIND_HELP.enum}: ${(f.values ?? []).map((v) => `\`${v}\``).join(', ')}` : KIND_HELP[f.kind];
    return `| \`${f.name}\` | ${what} | ${f.consistency ? 'yes' : ''} |`;
  });
  return ['| Field | Value | Checked for consistency |', '|---|---|---|', ...rows, ''].join('\n');
}

/** A blank sheet file of a type, exactly as the application would write it. */
export function blankSheetFile(type: SheetType): string {
  const sheet: Sheet = {
    id: NEW_ID_PLACEHOLDER,
    type,
    title: 'TITLE',
    tags: [],
    links: [],
    appearances: [],
    fields: {},
    body: '',
    extra: {},
    readIssues: [],
  };
  return serializeSheet(sheet);
}

function frontMatter(name: string, description: string): string {
  return `---\nname: ${name}\ndescription: ${description}\n---\n\n`;
}

const README = `# WYON project files, for an external AI

WYON contains no AI and runs no server. The author may ask the AI of their choice to read or change the
project folder. These files teach an AI how to do that without breaking anything.

Start with [format.md](format.md): it describes the folder, every file type and the rules to respect.
The skills are in [skills/](skills/), one folder each, with a \`SKILL.md\` file (name and description in the
header, then the steps). Ready-to-copy blank sheets are in [templates/](templates/).

## Skills

| Skill | Use it to |
|---|---|
| [wyon-create-blank-sheet](skills/wyon-create-blank-sheet/SKILL.md) | create a blank sheet of a given type, then fill it |
| [wyon-edit-sheet-fields](skills/wyon-edit-sheet-fields/SKILL.md) | change the fields or the text of an existing sheet |
| [wyon-create-link](skills/wyon-create-link/SKILL.md) | link two sheets (written on both sides) |
| [wyon-add-text-to-plan](skills/wyon-add-text-to-plan/SKILL.md) | add a text or a section to the plan |
| [wyon-check-files](skills/wyon-check-files/SKILL.md) | list the inconsistencies of the files, as WYON does; used after every change |
| [wyon-check-story-consistency](skills/wyon-check-story-consistency/SKILL.md) | overall consistency of the story |
| [wyon-check-character-physical](skills/wyon-check-character-physical/SKILL.md) | physical description of characters across the text |
| [wyon-check-chronology](skills/wyon-check-chronology/SKILL.md) | dates, order of events, characters who die and come back |
| [wyon-check-settings](skills/wyon-check-settings/SKILL.md) | places and decor that change without explanation |

The consistency skills only read: they report, they never edit the author's text.

## Golden rules

1. Never delete or rewrite what you do not understand. Unknown keys and unknown files are kept as they are.
2. Never invent an identifier that already exists, and never change an existing identifier.
3. Write real characters (« », non-breaking spaces, ’, …, —), not their ASCII stand-ins.
4. After your changes the author opens the project in WYON: it checks the files on opening, reports what is
   wrong without blocking, and offers repairs. A file you leave imperfect is never lost.

Format version described here: ${FORMAT_VERSION}.
`;

/**
 * The format documentation. `inSkill` is the copy shipped inside a skill folder, which must not link to anything
 * outside of it (not every skill carries the templates).
 */
function formatDoc(inSkill = false): string {
  const types = SHEET_TYPES.map((t) => `- \`${t}\`: ${TYPE_LABELS[t]}`).join('\n');
  const fieldSections = SHEET_TYPES.map((t) => `### \`${t}\`\n\n${fieldRows(t)}`).join('\n');
  const ideaHelp = inSkill
    ? 'see the wyon-create-blank-sheet skill'
    : 'see the wyon-create-blank-sheet skill and\n[templates/idea.md](templates/idea.md)';
  return `# Project file format

A project is a folder of plain text files. Only \`.md\` (prose) and \`.yaml\` (structure) are used.
The project is recognised by the file \`wyon.yaml\` at its root.

\`\`\`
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
\`\`\`

File names are free (they are slugs of the title by default) and may change: **identifiers**, not file names,
identify things. Never rely on a file name to find an entity; read the \`id\` in the header.

## Identifiers

Every entity (sheet, text, section, note) has an \`id\`: 12 characters among
\`0123456789abcdefghjkmnpqrstvwxyz\`, random (for example \`02631hz307xj\`). To make a new one, draw 12 random
characters of that alphabet and check that it appears nowhere in the project (search for it).
All links and references use the identifier.

## Header and body

Sheets, texts and notes are Markdown files with a YAML header between two \`---\` lines, then the body:

\`\`\`markdown
---
id: 02631hz307xj
type: character
title: Marie
---
Free text of the sheet, in Markdown.
\`\`\`

Keys the application does not know are kept untouched when it rewrites the file: you may add your own,
and you must not remove others'.

## wyon.yaml

\`\`\`yaml
format: ${FORMAT_VERSION}
title: My novel
language: fr        # language of the work: fr, en-GB, en-US
\`\`\`

## Sheets (\`fiches/*.md\`)

Common header keys: \`id\` (required), \`type\`, \`title\`, \`status\` (an identifier from the project's statuses, listed with a colour in \`wyon.yaml\`;
\`todo\` and \`done\` by default), \`tags\` (list of strings), \`links\`, \`appearances\`, then the fields of the type.
Every field is optional: an incomplete sheet is normal.

Sheet types:

${types}

Fields by type. Write a field only when you have a value; the keys below are the exact names.

${fieldSections}
### Links

\`\`\`yaml
links:
  - to: p0ej9y9526xp        # identifier of the other sheet
    label: sister of        # optional, the label seen from THIS sheet
\`\`\`

**A link is written in both sheets.** Each sheet has its own label (the other one may say "brother of").
A link declared on one side only is still understood, but is reported and needs repairing.

### Appearances

\`\`\`yaml
appearances:
  - text: myg0q7xfvajf          # identifier of a text where the sheet appears
  - text: 670xs07bjg52
    planned: true               # planned, not yet written
\`\`\`

## Texts (\`textes/*.md\`)

\`\`\`markdown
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
Il dit «\u00a0Viens\u00a0» et sourit…

Second paragraph.
\`\`\`

Only \`id\` is required. A text file is **not** in the reading order until it is listed in \`plan.yaml\`
(it then shows as "unplaced").

### Prose conventions

- Typography is written for real, following the language of the project (French: « » with non-breaking
  spaces, \` ?\` \` !\` \` ;\` \` :\` with a non-breaking space, ’ for apostrophes, …, — for dialogue).
- Link to a sheet: \`[Marie](wyon:fiche/02631hz307xj)\`.
- Footnote call \`[^n1]\`, its definition after the text: \`[^n1]: footnote text\`. Author and review notes:
  \`[^n2]: {author todo} text\`.
- Comment on a passage (CriticMarkup): \`{==passage==}{>>comment<<}\`.
- Do not use HTML.

## plan.yaml

\`\`\`yaml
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
\`\`\`

The depth-first order of this file is the narrative (reading) order. A text may appear once. Every
\`text:\` must be the identifier of an existing file in \`textes/\`.

## Inbox (\`inbox/*.md\`)

\`inbox/\` is the buffer the quick capture writes into while the author types; it is not a place to drop notes.
To hand the author an idea, create an \`idea\` sheet in \`fiches/\` (${ideaHelp}). A note found in \`inbox/\` when a project opens is turned into an idea
sheet automatically.

## Tolerance and consistency check

WYON reads everything it can and loses nothing. When it opens a project it checks and reports, without blocking:
unreadable file, duplicate identifier, unknown type or field, invalid value (a bad date), link to a missing sheet,
link written on one side only, sheet linked to itself, duplicated link, text missing from the plan or plan entry
without file, contradictory chronology. Do not try to hide these: fix what you broke, leave the rest.

## Rules for an AI that edits files

1. Read the target file and the files that reference it before changing anything.
2. Keep the header keys you do not know, and the order of the others.
3. Write YAML lists and strings as shown above; quote a string that contains \`:\` or starts with a special character.
4. When you change a link or a chronology relation (\`after\`, \`before\`, \`same-time\`), change both files.
5. Never rename an identifier. Renaming a file is allowed but useless.
6. Do not touch \`.versions/\`, \`.exports/\`, \`retours/\`, \`progress.yaml\`.
`;
}

const CREATE_BLANK_SHEET = (): string =>
  frontMatter('wyon-create-blank-sheet', 'Create a blank WYON sheet (character, place, object, ...) that WYON recognises, then fill it.') +
  `# Create a blank sheet

Inputs: the type (${SHEET_TYPES.map((t) => `\`${t}\``).join(', ')}) and a title.

1. Read [format.md](references/format.md), sections "Identifiers" and "Sheets".
2. Make a new identifier: 12 random characters among \`0123456789abcdefghjkmnpqrstvwxyz\`; search the project
   folder to be sure it is not used anywhere.
3. Copy the template of the type from [templates/](references/templates/) to \`fiches/<slug-of-title>.md\`
   (lower case, no accents, words separated by \`-\`; add a number if the name is taken).
4. Replace \`${NEW_ID_PLACEHOLDER}\` with the new identifier and \`TITLE\` with the title.
5. Fill only the fields you know (names in the table of the type in [format.md](references/format.md)); leave the others out
   rather than writing empty values. Put free text in the body, after the second \`---\`.
6. Do not add links here: use the wyon-create-link skill, which writes both sides.

Check: the file starts with \`---\`, has \`id\` and \`type\`, and the identifier appears in no other file.

${verifyStep('the new sheet')}`;

const EDIT_SHEET_FIELDS = (): string =>
  frontMatter('wyon-edit-sheet-fields', 'Change the fields, status, tags or text of an existing WYON sheet without losing anything.') +
  `# Edit the fields of a sheet

1. Find the sheet by its \`title\` or \`id\` in the headers of \`fiches/*.md\` (not by file name).
2. Read the whole file. Note every header key, including those you do not know.
3. Change only what was asked:
   - a field: use the exact key of the type from [format.md](references/format.md); respect its value kind (a date is
     \`YYYY\`, \`YYYY-MM\` or \`YYYY-MM-DD\`; a reference is an identifier, never a name);
   - the status: an identifier from the author's list (\`todo\`, \`done\` unless they defined others);
   - the body: keep the Markdown conventions of [format.md](references/format.md).
4. Keep \`id\`, \`links\` and \`appearances\` as they are, and every unknown key.
5. To refer to another sheet or text, search its identifier; if it does not exist, say so instead of inventing one.
6. If you change the type, keep all values: WYON flags the ones the new type does not know.

Check: the header is still valid YAML between two \`---\` lines; \`id\` is unchanged.

${verifyStep('the changed sheet')}`;

const CREATE_LINK = (): string =>
  frontMatter('wyon-create-link', 'Link two WYON sheets, written on both sides, with an optional label for each side.') +
  `# Create a link between two sheets

Inputs: sheet A, sheet B, optionally a label seen from A and a label seen from B.

1. Find both files and read their \`id\`.
2. In A, add to the header \`links\`: \`- to: <id of B>\` (and \`label: ...\` if any).
3. In B, add to the header \`links\`: \`- to: <id of A>\` (and its own \`label\`).
4. If the key \`links:\` does not exist yet, create it in the header, above the body.
5. Never link a sheet to itself and never write the same link twice on one side.

\`\`\`yaml
links:
  - to: p0ej9y9526xp
    label: sister of
\`\`\`

Check: both files changed, each pointing at the other's identifier. A link on one side only is reported by WYON.

${verifyStep('both sheets')}`;

const ADD_TEXT_TO_PLAN = (): string =>
  frontMatter('wyon-add-text-to-plan', 'Add a text (chapter, scene) or a section to the WYON plan.') +
  `# Add a text or a section to the plan

Create a text:

1. Make a new identifier (see wyon-create-blank-sheet, step 2).
2. Write \`textes/<slug-of-title>.md\` with a header holding at least \`id\` and \`title\`, then the prose
   (see "Texts" and "Prose conventions" in [format.md](references/format.md)).
3. Add \`- text: <id>\` to \`plan.yaml\`, in the \`items\` of the section where it belongs, at the right position:
   the order of the file is the reading order.

Create a section: add \`- section: <new id>\` with a \`title\` and an \`items\` list (possibly empty) at the
right place of \`plan.yaml\`.

Check: every \`text:\` of the plan has a file; no text appears twice; \`plan.yaml\` is still valid YAML.
A text file that is not listed in the plan is not lost: WYON shows it as unplaced.

${verifyStep('the new text and `plan.yaml`')}`;

/** Ends every skill that writes files. */
function verifyStep(files: string): string {
  return `Finally, run the wyon-check-files skill on ${files}. Fix every problem your change introduced, run it again
until none is left, and tell the author about the problems that were already there without fixing them.
`;
}

/** One entry per problem of the application check: the type makes a new kind fail to compile until described. */
const PROBLEM_HELP: Record<ProblemKind, string> = {
  'unreadable-file': 'a `.md` file of `fiches/` or `textes/` without a header of valid YAML between two `---` lines, or without `id`',
  'duplicate-id': 'the same `id` used by two entities (sheets, texts, sections of the plan, notes of `inbox/` and its trash)',
  'format-newer': `\`format\` in \`wyon.yaml\` greater than ${FORMAT_VERSION}`,
  'unknown-type': 'a sheet `type` that is not in the list of sheet types (an empty type is allowed)',
  'unknown-field': 'a header key that is not a common key nor a field of the sheet type, or not a key of a text',
  'invalid-value': 'a value of the wrong kind: a bad date, a list where a string is expected or the reverse, a value outside the listed ones',
  'broken-link': 'a `links` entry whose `to` is no existing sheet',
  'broken-reference': 'an identifier in a field, `appearances`, `location`, `characters`, `after`, `before` or `same-time` that does not exist, or is not of the expected kind (sheet or text)',
  'missing-reverse': 'sheet A links to sheet B but B does not link to A',
  'self-link': 'a sheet linked to itself',
  'duplicate-link': 'the same `to` twice in the `links` of a sheet',
  'order-conflict': 'the `after`, `before` and `same-time` relations form a cycle, or contradict the dates of the elements',
  'order-missing-reverse': 'an order relation written on one side only (`after` answers `before`, `same-time` answers `same-time`)',
  'order-self-reference': 'an element ordered relative to itself',
  'plan-unknown-text': 'a `text:` of `plan.yaml` without a text file',
  'plan-duplicate-node': 'the same identifier twice in `plan.yaml`',
};

const CHECK_FILES = (): string =>
  frontMatter(
    'wyon-check-files',
    'List the inconsistencies of the files of a WYON project (broken links, duplicate identifiers, invalid values), as the application does. Use it after creating or changing a file.',
  ) +
  `# Check the files

This skill only reads the project. Do not edit any file. It reports the same problems as WYON when it opens a project.

Read [format.md](references/format.md) for the layout, the keys and the value kinds.

1. Choose the scope: the whole project, or the files given. For given files, also read every file they point at
   or that points at them (search their identifiers), and report only the problems that involve them.
2. Collect the identifiers of \`fiches/*.md\`, \`textes/*.md\`, \`plan.yaml\`, \`inbox/*.md\` and \`inbox/.trash/*.md\`.
   Use a search or a script rather than your memory of the files.
3. Look for every problem of this table.

| Problem | What to look for |
|---|---|
${Object.entries(PROBLEM_HELP)
  .map(([kind, help]) => `| \`${kind}\` | ${help} |`)
  .join('\n')}

4. Report one line per problem: the kind, the file, the key, and what is wrong, naming elements by their title.
   An \`unreadable-file\` or a \`duplicate-id\` is an error, the rest are warnings. If there is none, say so.
`;

const READ_ONLY = `This skill only reads the project. Do not edit any file. Report findings to the author; they decide.

Report format, one entry per finding, most serious first:

- **What**: the contradiction, in one sentence.
- **Where**: file and identifier of each side, with a short quote.
- **Why it matters**: one sentence.
- **Suggestion**: optional, never applied.

If nothing is found, say so and list what you checked.
`;

const CHECK_STORY = (): string =>
  frontMatter('wyon-check-story-consistency', 'Review the overall consistency of a WYON story: plot, motivations, facts that contradict each other.') +
  `# Overall consistency of the story

${READ_ONLY}
1. Read \`plan.yaml\`, then the texts in that order, then the sheets (\`fiches/\`).
2. Follow the plot: facts established early and contradicted later, events whose cause is never given,
   motivations that change without reason, loose ends, knowledge a character could not have yet.
3. Compare the texts with the sheets: a sheet states something the text contradicts, or the reverse.
4. Mention first what breaks the story, then what only looks odd.
`;

const CHECK_PHYSICAL = (): string =>
  frontMatter('wyon-check-character-physical', 'Check the physical description of WYON characters across all texts: eye colour, hair, height, age, marks.') +
  `# Physical description of characters

${READ_ONLY}
1. List the character sheets (\`type: character\`) and their physical fields: \`age\`, \`height\`, \`eyes\`, \`hair\`,
   \`distinguishingMarks\`, \`birthDate\`, \`deathDate\`.
2. For each character, go through the texts in plan order and collect every physical detail, with its place.
3. Report: a detail that differs between two passages (green eyes at the start, blue at the end), a text that
   contradicts the sheet, an age that does not fit the dates, a mark that appears or vanishes.
4. A change that the story explains (dye, injury, time passing) is not a contradiction: do not report it.
`;

const CHECK_CHRONOLOGY = (): string =>
  frontMatter('wyon-check-chronology', 'Check the chronology of a WYON story: dates, order of events, a dead character who returns.') +
  `# Chronology

${READ_ONLY}
1. Collect the dates: \`date\` of texts and of event sheets, \`birthDate\` and \`deathDate\` of characters.
2. Collect the order relations \`after\`, \`before\`, \`same-time\` of texts and events, and the narrative order of \`plan.yaml\`.
3. Report: dates that contradict an order relation, an event before its cause, a character present or speaking
   after their \`deathDate\` or before their \`birthDate\`, durations that do not add up, seasons or days of the
   week that clash.
4. Narrative order is not chronological order: a flashback is fine, a contradiction is not.
`;

const CHECK_SETTINGS = (): string =>
  frontMatter('wyon-check-settings', 'Check places and decor of a WYON story: a house that changes size, an object that vanishes without explanation.') +
  `# Places and decor

${READ_ONLY}
1. Read the place, object and environment sheets (\`type: place\`, \`object\`, \`environment\`): \`description\`,
   \`sizeAndAspect\`, \`landmarks\`, \`rules\`, \`currentOwner\`.
2. Go through the texts in plan order and collect each description of a place or object, with its place.
3. Report: a place that changes size, layout or look without a reason, a landmark that disappears (a tree in the
   middle of the square), an object that changes hands or place with no scene explaining it, a world rule
   broken by a scene.
4. Check that each text's \`location\` matches the place described in the prose.
`;

const EXPLORE_PROJECT = (): string =>
  frontMatter(
    'wyon-explore-project',
    'Answer a question about a WYON story: a character, a place, an object, an event, the plot, what happens when.',
  ) +
  `# Find information in the project

This skill only reads the project. Do not edit any file.

Read [format.md](references/format.md) for the layout of the files.

1. Find the sheet in \`fiches/*.md\`: search its \`title\` and, for a character, every name and nickname under \`identities\`.
   File names are not reliable. Keep its \`id\`.
2. Follow the identifier: search it in the whole project. It appears in the \`links\` of other sheets, the \`appearances\`,
   the \`characters\` and \`location\` of texts, and the prose (\`wyon:fiche/<id>\`).
3. Read the texts where it appears, in the order of \`plan.yaml\`. Search the names too: the prose may mention it without a link.
4. For a question about the story as a whole, read \`plan.yaml\` and the \`summary\` of the sections and texts first.
5. Ignore \`.versions/\`, \`.exports/\`, \`retours/\` and \`inbox/.trash/\`: they hold old content.

Answer in the language of the author. Cite where each fact comes from (title of the text or sheet). Say when the
project does not tell, and never invent. Report two sources that contradict each other.
`;

function templateFiles(prefix: string): Record<string, string> {
  return Object.fromEntries(SHEET_TYPES.map((type) => [`${prefix}${type}.md`, blankSheetFile(type)]));
}

/** The skills and the files each one carries, by path relative to `.agents/skills/` in a project. */
export function buildAiSkills(): Readonly<Record<string, string>> {
  const format = formatDoc(true);
  return {
    'wyon-create-blank-sheet/SKILL.md': CREATE_BLANK_SHEET(),
    'wyon-create-blank-sheet/references/format.md': format,
    ...templateFiles('wyon-create-blank-sheet/references/templates/'),
    'wyon-edit-sheet-fields/SKILL.md': EDIT_SHEET_FIELDS(),
    'wyon-edit-sheet-fields/references/format.md': format,
    'wyon-create-link/SKILL.md': CREATE_LINK(),
    'wyon-add-text-to-plan/SKILL.md': ADD_TEXT_TO_PLAN(),
    'wyon-add-text-to-plan/references/format.md': format,
    'wyon-check-files/SKILL.md': CHECK_FILES(),
    'wyon-check-files/references/format.md': format,
    'wyon-explore-project/SKILL.md': EXPLORE_PROJECT(),
    'wyon-explore-project/references/format.md': format,
    'wyon-check-story-consistency/SKILL.md': CHECK_STORY(),
    'wyon-check-character-physical/SKILL.md': CHECK_PHYSICAL(),
    'wyon-check-chronology/SKILL.md': CHECK_CHRONOLOGY(),
    'wyon-check-settings/SKILL.md': CHECK_SETTINGS(),
  };
}

/** Every generated file, by path relative to `docs/ai/`. */
export function buildAiDocs(): Readonly<Record<string, string>> {
  const skills = Object.entries(buildAiSkills()).map(([path, content]) => [`skills/${path}`, content] as const);
  return {
    'README.md': README,
    'format.md': formatDoc(),
    ...Object.fromEntries(skills),
    ...templateFiles('templates/'),
  };
}
