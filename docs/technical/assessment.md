# Assessment of the technical phase

Closing of the 11 topics of the [plan](README.md). 47 technical decisions (T1 to T47), completed by D96 and D97 on the product side. Nothing has been committed to date.

## Retained stack

| Layer | Choice |
|---|---|
| Platforms | Linux, Windows, macOS (T1, T2) |
| Application | Electron, TypeScript, Angular (T3, T4, T6); link map with Foblex Flow (T7) |
| Editor | Tiptap (T13) |
| Data | Folder of Markdown (YAML front matter) and YAML files, stable identifiers, tolerant reading (T8 to T12) |
| Exchanges | Word (`docx`, import by direct reading of the .docx), ePub, PDF, Markdown, text (T21 to T25) |
| Versions | `diff` in two levels, lines then words (T26 to T29) |
| Languages | Transloco, language packs, typography profiles (T30 to T33) |
| Code | Single repository with npm workspaces: `core`, `exchange`, `shell`, `ui`; ports and adapters; enforced boundaries (T34, T35) |
| Tests | Vitest, component tests, Playwright on Electron (T36) |
| Distribution | electron-builder (T37) |
| Synchronisation | Asynchronous three-way merge on the client side; paid SaaS server, end-to-end encryption, recovery key (T39 to T47, D96, D97) |

## What a prototype proves

| Prototype | Tests | What it proves |
|---|---|---|
| `link-map` (Angular 22) | 59 | Links in both sheets and their check, timelines from relations and dates, Transloco (hot language change, plurals) |
| `word` | 20 | Word export and import with tracked changes, comments and replies, invisible anchors, opening in LibreOffice |
| `versions` | 21 | Exact and restorable word differences, merging of chunks, counters |
| `typography` | 30 | Idempotent rule engine, three profiles, 100,000 words in 71 ms |
| `architecture` | 52 + 4 + 3 + 4 E2E | Boundaries enforced mechanically, Electron isolation, AppImage and deb packages |
| `sync` | 44 | Three-way merge, multi-client and failure scenarios, end-to-end encryption, minimal HTTP server |

The editor (`editor`) was validated as a prototype at step 4; its tests are not rerun here.

Rerun at closing: `word` 20, `versions` 21, `typography` 30, `sync` 44, `link-map` 59, `architecture` (core 52, shell 4, ui 3): all pass.

## What remains unverified or to be done

To be handled before or during construction, by order of importance for the project:

1. **Integrate the prototypes into the real repository.** The prototypes are separate and use two TypeScript versions (6.0 and 7.0.2); alignment on 6.0 remains to be done. The versions code uses `node:fs` and must go through the `ProjectStore` port, which cannot write yet.
2. **Windows and macOS:** packages not built, continuous integration on three systems, code signing and notarisation (costs not verified), automatic updates.
3. **Real Word:** no test with a file annotated by a real reviewer (postponed by you).
4. **Typography:** rules to be confirmed against a reference (D90); integration of the engine into Tiptap not done.
5. **Screens:** versions, synchronisation conflicts, link map (Foblex rendering) and timelines not built.
6. **ePub and PDF** not prototyped.
7. **Server:** sharing and revocation between co-authors, real accounts, undetected rollback, operation, pricing, GDPR, TLS (see [sync-server.md](sync-server.md)).
8. **Provisional syntaxes** of links, notes and comments (T15) to be fixed.

## Where to read what

[decisions.md](decisions.md) for the choices; one document per topic for the evidence and limits: [desktop-shell](desktop-shell.md), [ui-framework](ui-framework.md), [file-format](file-format.md), [editor](editor.md), [map-and-timelines](map-and-timelines.md), [word-exchange](word-exchange.md), [versions](versions.md), [typography-and-languages](typography-and-languages.md), [architecture](architecture.md), [sync](sync.md), [sync-server](sync-server.md).
