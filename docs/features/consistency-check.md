# File consistency check

Checks that the project files are usable. Nothing is ever blocking (D9, D55).

## On opening the project

1. WYON checks the structural consistency of the files.
2. If there are errors, the **Consistency block of the project home lists the problems** and offers tools to fix them.
3. The author can fix them, or leave them and carry on: the project opens in all cases.

## Detected problems

For now:
- **contradictory order** between sheets (chronological or narrative);
- **link to a non-existent sheet**;
- **non-existent** or unknown **field** in a sheet;
- **incomprehensible or unauthorised value format** in a field.

The list may grow. These problems come from manual edits or edits by an AI (see [ai-integration.md](ai-integration.md)); the WYON interface cannot create them.

## Repairing

Each problem has a repair (button on its row):

- **immediate** when nothing is lost: missing identifier, one-way link or order, duplicate, link or order to itself;
- **after confirmation** when a piece of information is removed or replaced: broken reference, unusable value or field, unreadable header (the old content stays in the text);
- **after a choice by the author**: duplicate identifier, unknown type, contradictory order;
- a **newer format** can be forced to the known format after a warning, updating WYON remaining preferable.

The global button processes in one go everything that requires no choice (the first two cases), after showing the list of what will be done and recommendations. The newer format is never part of it.

Every repair first copies the modified files into `.wyon-repair/`.

## On the sheet concerned

The problem is **shown again where it is**: on sheet A, the conflicting order field is highlighted in **red** with a message ("inconsistent"). Same for a field with an incorrect format. The **same fixing tools** as on opening are available; the author can also ignore the error.

## If the file is damaged

- WYON displays everything it manages to read and lets it be used (D23).
- Only an **entirely unreadable** sheet cannot be used: WYON then tells the author that they must fix it themselves.

## Principles

- We report, we offer tools, the author decides.
- An unfixed problem stays visible but blocks nothing.
