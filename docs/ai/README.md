# WYON project files, for an external AI

WYON contains no AI and runs no server. The author may ask the AI of their choice to read or change the
project folder. These files teach an AI how to do that without breaking anything.

Start with [format.md](format.md): it describes the folder, every file type and the rules to respect.
The skills are in [skills/](skills/), one folder each, with a `SKILL.md` file (name and description in the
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

Format version described here: 2.
