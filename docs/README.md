# WYON - Documentation

WYON (Write Your Own Novel) is a turnkey tool for writing short stories, novels and so on, and for organising the ideas that lead to them.

Current phase: the functional and technical phases are closed; phase 1 (solo author), phase 1 bis (Word feedback, exports) and phase 1 ter (opening up to external AIs) are implemented. See the status below. Installation and commands: [../README.md](../README.md).

## Implementation status

| Phase of the [roadmap](roadmap.md) | Status | Where |
|---|---|---|
| 1: foundation for a solo author | Implemented: home and projects, quick note, story bible and link map, plan, timelines and arcs, Tiptap editor with per-language typography, margin notes, sheet panel, versions, progress, typography, consistency, settings | `packages/core`, `apps/ui`, `apps/shell` |
| 1 bis: Word feedback, exports | Implemented: Word, Markdown, plain text, ePub and PDF export; import of annotated Word files; Feedback screen | `packages/exchange`, `apps/ui/src/app/feedback`, `apps/ui/src/app/exchange` |
| 1 ter: external AIs | Implemented: documentation of the format, action and consistency skills, generated from the code ([ai/README.md](ai/README.md)); no AI and no server in WYON | `packages/core/src/ai-docs.ts`, `docs/ai/` |
| 2: co-writing, synchronisation | Not started in the application; prototypes and studies only ([technical/sync.md](technical/sync.md), [technical/sync-server.md](technical/sync-server.md)) | |

Verified: unit tests (`npm test`), types, architecture boundaries, and end-to-end tests on the real Electron application, run headless (Playwright). Journeys covered: project creation, capture and classification of a note, sheet and link, writing a text (Markdown and typographic characters on disk), reordering the plan, Markdown export to a file, language change, isolation (no `require`, no `process`, no `ipcRenderer`), reload.

Not verified or still to do: Windows and macOS (no package built), code signing, automatic updates, continuous integration, rpm (tool missing on the build machine), screen reader accessibility, project closed in the interface after a window reload (reopen it from the recent projects).

## Index

| File | Content |
|---|---|
| [synthesis.md](synthesis.md) | **Functional synthesis**: entry point to understand WYON |
| [vision.md](vision.md) | Vision, target audience, guiding principles |
| [ux-principles.md](ux-principles.md) | Interaction design principles (mouse vs keyboard, adaptability) |
| [features/quick-capture.md](features/quick-capture.md) | Capture of inspiration outside any framework, classified as a sheet or a text on closing |
| [features/world-building.md](features/world-building.md) | Story bible: characters, places, objects, ideas, links |
| [features/structure.md](features/structure.md) | Structure of the work, plan, narrative arcs |
| [features/writing.md](features/writing.md) | Writing experience, styles, shortcuts, versions |
| [features/progress.md](features/progress.md) | Progress tracking, goals, statuses |
| [features/assistance.md](features/assistance.md) | Writing aids without AI |
| [features/ai-integration.md](features/ai-integration.md) | Integration of an external AI: readable format, skills, tolerance |
| [ai/README.md](ai/README.md) | Documentation of the format and skills for an external AI (generated from the code, in English) |
| [features/annotations.md](features/annotations.md) | Footnotes, author notes, comments |
| [features/versions.md](features/versions.md) | History, differences, fine-grained restore |
| [features/editor-appearance.md](features/editor-appearance.md) | Layout, themes, fonts |
| [research/typography-and-fonts.md](research/typography-and-fonts.md) | Research: dialogue typography and fonts |
| [features/typography-profiles.md](features/typography-profiles.md) | Global, reusable typography profiles |
| [features/export.md](features/export.md) | Export formats |
| [features/collaboration.md](features/collaboration.md) | Co-authors, reviewers, editor, suggestions, conflicts |
| [features/word-exchange.md](features/word-exchange.md) | Word export and import in detail (proposal) |
| [features/storage-and-sync.md](features/storage-and-sync.md) | Local files, synchronisation, projects and library |
| [features/localization.md](features/localization.md) | Interface languages and typography of the work |
| [features/sheet-types.md](features/sheet-types.md) | Sheet types and suggested fields (proposal) |
| [ux/screens.md](ux/screens.md) | Screens and navigation (proposal) |
| [features/sheet-panel.md](features/sheet-panel.md) | Automatic and manual sheet panel |
| [features/consistency-check.md](features/consistency-check.md) | Non-blocking consistency check of the files |
| [features/settings.md](features/settings.md) | Global and per-project settings |
| [roadmap.md](roadmap.md) | Functional roadmap by phases |
| [release.md](release.md) | Release procedure |
| [research/editor-workflow-market.md](research/editor-workflow-market.md) | State of the art: exchanges with editors and reviewers |
| [technical/README.md](technical/README.md) | Technical phase: topic plan, desktop shell, technical decisions |
| [decisions.md](decisions.md) | Log of the decisions taken |
| [open-questions.md](open-questions.md) | Questions still open |

## Conventions

- Documentation written in English, file names in English.
- One file per topic, keep it short; split as soon as a file grows.
- Every validated decision is recorded in [decisions.md](decisions.md).
