# Link map and timelines

Topic 5 of the [technical plan](README.md). Originating needs: D43, D49, D60, D63, D65 ([../features/structure.md](../features/structure.md), [../ux/screens.md](../ux/screens.md)).

**Decisions: T16 to T20.** Code and tests: `prototypes/link-map/` (`core/links.ts`, `timeline/`), 55 tests pass.

## Link map

Library: Foblex Flow (T7, see [ui-framework.md](ui-framework.md)).

- **A link is written in both sheets** (T16), the author's choice: each sheet is complete and readable on its own (by the author, by an external AI, D22), and opening a sheet does not require going through the others to find its links.
- Each sheet carries **its own label** of the link, optional ("father of" on one side, "son of" on the other); two different labels are not an error.
- Form in the sheet header (provisional): `links: [{to: ID, label: "father of"}]`.
- The possible divergence between the two files is handled by the **consistency check on opening** (D55), which detects: one-way link, non-existent target, link of a sheet to itself, duplicate. Proposed repair: add the missing side; never a silent deletion.
- **Tolerant reading** (D23): a link declared on one side only exists all the same (union of both directions). An external change to a single file loses nothing.
- Creating or deleting a link writes or modifies both files. Writing is not atomic across two files: an interruption between the two leaves a one-way link, detected and repairable at the next opening.
- Card positions and saved filters are in `carte.yaml` (T8).

## Narrative timeline

- It is the **reading order**, a total order, carried by `plan.yaml` (T11) (T18).
- Display: vertical list, one text per line, reordered by native drag and drop (or Alt+Up and Alt+Down); arcs are columns on the right.

## Chronological timeline

Vertical display: one moment per line (the "columns" of the computation), simultaneous elements side by side, with the same arc strokes as the narrative timeline (and the arc letter on the elements of a shared moment). Without any date or relation, the timeline is replaced by an explanation.

The order comes from **two combinable sources** (T17):

1. **Relations**: "before", "after", "at the same time", written in **both** entities (same principle as links).
2. **Dates**, optional: `YYYY`, `YYYY-MM` or `YYYY-MM-DD`, negative year possible. A date is an **interval** (a year covers the whole year): A is before B only if A ends before B begins. Overlapping dates give no order, which avoids manufacturing a false order ("1950" versus "2 March 1950").

An element can have a date, relations, both or nothing. An element without a date is placed by its relations, including **between two dated elements**.

Clarification with respect to D43: the chronology is not only relative, it can also be **computed from dates**.

### Column computation (T19)

Pure function, without side effects (`layoutTimeline`):

1. "at the same time" elements are merged into one node;
2. the declared relations and the certain orders deduced from the dates form a graph;
3. **cycles** are identified (strongly connected components) and merged into one node;
4. each node receives a column by the longest path; within a column, sort by date then by title.

Guarantee: **no input makes the computation fail**. Every element receives a column and the problems come out as a list.

| Detected problem | Typical cause |
|---|---|
| `missing-reverse` | Relation written on one side only (manual or AI edit) |
| `unknown-reference`, `self-reference` | Non-existent identifier, element linked to itself |
| `invalid-date` | Unreadable date |
| `date-contradiction` | Relation contrary to the dates (A before B while A is dated after B); "at the same time" with clearly different dates |
| `cycle` | A before B before C before A; or "at the same time" and "before" between the same elements |

Declared relations are kept in case of contradiction with the dates and reported to the author, who decides.

### Gestures (pure functions, tests)

- Dropping an element between A and B: `placeBetween` erases its old relations and writes "after A" and "before B" in both sheets concerned.
- `setRelation`, `clearRelations`, `repairTimeline`: each writes or corrects both sides, never modifies its input, only deletes references to non-existent elements.

### Measurements and checks

- 1000 elements (a third dated, 500 relations): column computation in less than 2 s in the test; not measured more precisely (the computation compares all dated pairs, quadratic: to be optimised if thousands of dated elements are expected).
- Demonstration page `/timeline`: column timeline, buttons to inject a cycle, a date contradiction, a one-way relation, and to repair. Verified in the browser (cycle reported, three elements merged into one column) and by test.

### Limits

- **Invented calendars** (fantasy, science fiction): decision T20, no own calendar. The author writes the fictional date in the event title ("Year 12 of the reign") and orders with "before" / "after"; the `date` field remains Gregorian and optional.
- **Proportional time scale** (spacing according to dates): not done; the timeline uses regular columns.
- **Swimlanes** by character, place or arc, and rendering with Foblex Flow: not built (the demonstration uses simple HTML columns).
- Real drag and drop on the timeline: not built; only the logic is tested.
- Optimisation of the computation for very many dated elements: not done.
