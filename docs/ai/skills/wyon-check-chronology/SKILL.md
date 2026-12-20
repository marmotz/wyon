---
name: wyon-check-chronology
description: Check the chronology of a WYON story: dates, order of events, a dead character who returns.
---

# Chronology

This skill only reads the project. Do not edit any file. Report findings to the author; they decide.

Report format, one entry per finding, most serious first:

- **What**: the contradiction, in one sentence.
- **Where**: file and identifier of each side, with a short quote.
- **Why it matters**: one sentence.
- **Suggestion**: optional, never applied.

If nothing is found, say so and list what you checked.

1. Collect the dates: `date` of texts and of event sheets, `birthDate` and `deathDate` of characters.
2. Collect the order relations `after`, `before`, `same-time` of texts and events, and the narrative order of `plan.yaml`.
3. Report: dates that contradict an order relation, an event before its cause, a character present or speaking
   after their `deathDate` or before their `birthDate`, durations that do not add up, seasons or days of the
   week that clash.
4. Narrative order is not chronological order: a flashback is fine, a contradiction is not.
