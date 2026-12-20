# Functional synthesis of WYON

Closing of the functional discussion phase. This document summarises what WYON offers; the detail is in the linked files and every choice is traced in [decisions.md](decisions.md).

## In one sentence

A **desktop application** that lets an author **note ideas, build their world, structure and write their work, track progress and exchange with reviewers**, without ever imposing a method.

## Guiding principles

- **The software adapts to the author** (architect, gardener, inspired) and **freedom is the key word**: nothing mandatory, everything can be completed later ([vision.md](vision.md)).
- **Mouse to organise** (drag and drop, drawn links, link map), **keyboard to write**; every mouse action has an equivalent in the palette and a configurable shortcut ([ux-principles.md](ux-principles.md)).
- **Local files, readable text**, tolerant reading, no AI in WYON but skills for the author's external AI.
- Synchronisation and co-writing: **later**, never mandatory.

## What WYON does

| Area | Content | Detail |
|---|---|---|
| Capture | Free note opened in one gesture, classified as a sheet or a text as soon as it is closed | [quick-capture.md](features/quick-capture.md) |
| Story bible | Sheets (character with multiple identities, place, object, organisation, event, idea, environment, documentation with media), links, filterable link map | [sheet-types.md](features/sheet-types.md), [world-building.md](features/world-building.md) |
| Structure | Sections (groups) and texts (content), free labels, two orders (chronological, narrative), relative order, timelines, arcs | [structure.md](features/structure.md) |
| Writing | One text at a time with tabs, literary styles, automatic sheet panel, actions on a selection, notes in the margin, fine-grained versions | [writing.md](features/writing.md), [sheet-panel.md](features/sheet-panel.md), [annotations.md](features/annotations.md), [versions.md](features/versions.md) |
| Appearance and typography | Centred, justified text, light and dark themes, readable fonts, typography and layout profiles | [editor-appearance.md](features/editor-appearance.md), [typography-profiles.md](features/typography-profiles.md) |
| Progress | Counting, goals, editable statuses, writing streak and calendar | [progress.md](features/progress.md) |
| Editorial feedback | Word export, import of the annotated Word file, processing of suggestions, replies | [word-exchange.md](features/word-exchange.md), [collaboration.md](features/collaboration.md) |
| Consistency | Non-blocking check of the files on opening; story checks through skills for an external AI | [consistency-check.md](features/consistency-check.md), [ai-integration.md](features/ai-integration.md) |
| Navigation | One window, areas, action palette, project home, configurable start-up | [ux/screens.md](ux/screens.md) |
| Settings | Global (language, history, shortcuts, statuses, profiles, fonts, start-up) and per project | [settings.md](features/settings.md) |
| Languages | Interface and work in French, British English, American English | [localization.md](features/localization.md) |

## The three author profiles served

- **Architect**: story bible and plan first, planned appearances, sheet panel opening by itself while writing.
- **Gardener**: writes right away, creates sheets and links from the selected text.
- **Inspired**: quick note, classifies whenever they want.

## Roadmap

See [roadmap.md](roadmap.md).

## Points left to check or clarify

- **Typography**: confirm the starting rules (French, British English, American English) against a reliable typographic reference ([research/typography-and-fonts.md](research/typography-and-fonts.md)).
- **Fonts**: licence and rendering of each candidate font (only Atkinson Hyperlegible Next has been checked) ([features/editor-appearance.md](features/editor-appearance.md)).
- **Writing aids without AI** (repetitions, built-in advice): principle retained, but word lists, detection thresholds and content of the advice not detailed ([features/assistance.md](features/assistance.md)).
- **Skills for an external AI**: families retained (action and consistency), but precise content not detailed ([features/ai-integration.md](features/ai-integration.md)).
- **Market study**: no data found on the practices of French publishing houses ([research/editor-workflow-market.md](research/editor-workflow-market.md)).

## Implications to discuss in the technical phase

Without deciding anything, here is what the functional needs will require examining:
- readable text file format, **tolerant reading** and consistency check on opening;
- reading and writing **.docx** with tracked changes, comments and invisible anchors;
- **text comparison** (versions, Word import without tracked changes);
- **link map** that stays fluid with hundreds of sheets;
- keyboard-driven rich text editor, with margin notes;
- playback of embedded media (images, sounds, videos);
- internationalisation and typography profiles;
- desktop application, local files, synchronisation and co-writing to be anticipated for later.
