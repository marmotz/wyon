# Technical phase

Opened after the closing of the functional phase (D95). Principle: **technology follows from the needs**, described in [../synthesis.md](../synthesis.md). Each choice is justified by a functional need and traced in [decisions.md](decisions.md).

**Phase closed: see the [assessment](assessment.md).**

**Implementation: see "Implementation status" in [../README.md](../README.md) and [architecture.md](architecture.md).**

## Topics, in the proposed order

| # | Topic | Functional need behind it | Status |
|---|---|---|---|
| 1 | Framework: platforms, preferences | Single desktop application (D27) | Done (T1, T2) |
| 2 | Desktop application technology (web or native) | Rich editor, media, link map | Done: Electron and TypeScript (T3, T4), see [desktop-shell.md](desktop-shell.md) |
| 2 bis | UI framework (for example Angular, React, Vue, Svelte) | Rich components, shared state, tests | Done: Angular (T6), link map with Foblex Flow after a prototype (T7), see [ui-framework.md](ui-framework.md) |
| 3 | Format of the project files | Readable text, tolerant reading, versions, external AI (D14, D22, D23) | Done: Markdown and YAML folder (T8 to T12), see [file-format.md](file-format.md); syntaxes to be specified |
| 4 | Rich text editor | Keyboard first, margin notes, literary styles, typography per language | Done: Tiptap (T13 to T15), prototype validated, see [editor.md](editor.md) |
| 5 | Link map and timelines | Links drawn with the mouse, hundreds of sheets | Done: links in both sheets, timelines from relations and dates (T16 to T19), see [map-and-timelines.md](map-and-timelines.md); timeline rendering to be built |
| 6 | Word import and export, other formats | Exchange with editors (D25, D93, D94) | Done for Word: T21 to T25, see [word-exchange.md](word-exchange.md); ePub and PDF to be built |
| 7 | Versions and text comparison | Fine-grained history (D72 to D74, D80) | Done: T26 to T29, see [versions.md](versions.md); screens to be built |
| 8 | Internationalisation and typography profiles | Three language variants (D46, D82) | Done: T30 to T33, see [typography-and-languages.md](typography-and-languages.md); rules to be confirmed against a reference |
| 9 | Code organisation, tests, distribution | Quality, maintainability | Done: T34 to T38, see [architecture.md](architecture.md); Windows, macOS, signing and continuous integration to be done |
| 10 | Preparing synchronisation and co-writing | Phase 2, not to be prevented (D21) | Done: T39 to T43, see [sync.md](sync.md); server: topic 11 |
| 11 | Synchronisation server and encryption | Co-writing and several computers (D96, D97) | Done as a prototype: T44 to T47, see [sync-server.md](sync-server.md); sharing between co-authors, real accounts, operation and GDPR to be done |
