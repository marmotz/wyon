# Progress tracking

Validated pillar. Details under discussion: the **Proposal** part is to be validated.

## Elements already retained

- Word counter, goals per day or per project.
- Status per text, section or sheet: **To complete** and **Done** at first, editable (see below).
- Writing streak and statistics.
- Deadlines and milestones.
- Statistics on the project home page (D66): words written, progress by status, goals, recent activity, pending problems.
- The progress status exists on **all** sheets (D39).

## Principles

- Optional: an author who wants no goal sees no goal.
- Visible without being intrusive (never any imposed pressure).
- Statuses also apply to the elements of the [structure](structure.md).

## Proposal (to be validated)

### Counting

- Manuscript words only: author notes and sheets do not count; footnotes count as text.
- Two figures: project total and words written today (net of deletions).
- Counter visible in the editor, discreet, hideable.

### Goals (all optional)

- **Per day**: a number of words entered by the author; without an entry, computed when the project has a goal and a deadline (words remaining in the morning, spread over the remaining days). A value equal to the computation is not saved, so that it keeps following; a lower value is reported. No session goal.
- **For the project**: a target word count, possibly with a date.
- **For a section or a text**: a target length.
- No penalty for a missed goal: the gap is shown, nothing more.

### Statuses

- Deliberately short starting list (D84): **To complete** and **Done**. No "final" status: everything stays editable. An element without a status is neutral.
- **Editable by the author on the project home** (rename, add, delete), since everyone has their own vocabulary (for example adding "In progress" or "Proofread"). Statuses are specific to each project (stored in `wyon.yaml`), not to the application settings.
- **One colour per status** (D84), chosen from a predefined palette: "To complete" in orange, "Done" in green at first. The label always stays visible, colour never carries the information on its own. A status cannot be deleted while a text or a sheet uses it.
- A status changes in one gesture (click, shortcut, palette).
- The progress of a section is derived from its texts (for example 3 texts out of 5 "revised").

### Display

- **Project home**: global gauge, breakdown by status, activity of the last days.
- **Plan**: status visible on each text, progress on each section.
- **Progress area**: history of writing days, current streak, goals.
- **Link map**: possibility of colouring sheets by status.

### Writing streak

Retained (D88). Counter of **consecutive days on which the author wrote**, such as "12 days in a row", to encourage regularity. Optional, can be turned off.

### Writing calendar

A **visual calendar in the style of GitHub contributions** (D88): each day is a cell, coloured more or less darkly according to the quantity written (words or characters). It gives at a glance a map of writing activity over the year. Shown in the Progress area and, in a reduced version, on the project home.
