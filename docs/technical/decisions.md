# Technical decisions

| # | Decision | Source |
|---|---|---|
| T1 | Platforms targeted from the start: Linux, Windows, macOS | Technical 1 |
| T2 | No imposed technology preference: recommendation based on the needs | Technical 1 |
| T3 | Web technology, in an **Electron** desktop shell | Technical 2 |
| T4 | Language: **TypeScript** | Technical 2 |
| T5 | Business logic is separated from the interface and the shell, so it can change later | Technical 2 |
| T6 | UI framework: **Angular** (mastered by the author); link map with Foblex Flow or ng-diagram, to be decided by a prototype | Technical 2 bis |
| T7 | Link map: **Foblex Flow** (prototype `prototypes/link-map/`: links from the whole card, 200 cards fluid, filters and saved positions validated; ng-diagram as plan B) | Technical 2 bis |
| T8 | Project format: **folder of Markdown (YAML header) and YAML files**, one file per entity; known file types only, no WYON-specific extension | Technical 3 |
| T9 | The project is recognised by a `wyon.yaml` file at the root (title, language, format version, profiles) | Technical 3 |
| T10 | Versions: readable snapshots in `.versions/<text id>/` next to the versioned file, without Git; ten kept | Technical 3 |
| T11 | The order and hierarchy of texts are in `plan.yaml`, isolated so that they can be split later | Technical 3 |
| T12 | Stable identifiers in each header; links by identifier; tolerant reading (unknown keys kept, broken link = warning) | Technical 3 |
| T13 | Editor: **Tiptap** (ProseMirror) with ngx-tiptap and `@tiptap/markdown`, prototype validated (identical round trip, 100,000 words fluid) | Technical 4 |
| T14 | Typography: the **real characters** are written into the file; indents, line spacing and justification in the profile; "reapply the profile" command for pasted text | Technical 4 |
| T15 | File syntaxes (provisional): sheet link `[x](wyon:fiche/ID)`, notes `[^id]` with definitions `[^id]: {flags} text`, comments `{==passage==}{>>comment<<}` | Technical 4 |
| T16 | Map links: **written in both sheets**, label specific to each sheet, optional; divergences detected and repairable by the consistency check; tolerant reading (union of both directions) | Technical 5 |
| T17 | Chronological timeline: order derived from **relations** (written in both entities) and **optional dates** (`YYYY`, `YYYY-MM`, `YYYY-MM-DD`, read as intervals); clarifies D43 | Technical 5 |
| T18 | Narrative timeline: total order carried by `plan.yaml` (T11) | Technical 5 |
| T19 | Timeline columns computed by a pure function that never crashes: cycles and contradictions reported, all elements placed | Technical 5 |
| T20 | No invented calendar: a fictional date is written in the event title and order goes through "before" / "after"; the `date` field stays Gregorian and optional | Technical 5 |
| T21 | Word export with the `docx` library: real headings, real footnotes, author notes never exported, previous comments with replies and state | Technical 6 |
| T22 | Word import by reading the .docx directly (`jszip`, `fast-xml-parser`, custom code); no conversion to HTML | Technical 6 |
| T23 | Export anchors: a Word bookmark `wyon_<id>` on the title of each text and a custom property `WyonExportId`; no hidden text | Technical 6 |
| T24 | Snapshot of each export kept in `.exports/`, deletable, to compare a text edited without tracked changes; without a bookmark, attachment by identical paragraph then by similarity, otherwise "unattached" | Technical 6 |
| T25 | Other formats: ePub (`epub-gen-memory`), PDF (HTML printing by Electron), Markdown and plain text; to be prototyped during construction | Technical 6 |
| T26 | Difference between versions: `diff` library, two-level computation (lines then words) on the Markdown text of the file | Technical 7 |
| T27 | Readable blocks: changes separated by at most 3 unchanged words are merged (adjustable), never across a blank line; addition and deletion counters in words, computed on read | Technical 7 |
| T28 | Fine-grained restore: taking a block replaces the current passage with the old one, difference recomputed after each take; taking all blocks restores the old text exactly | Technical 7 |
| T29 | Side by side and inline come from the same blocks, rendered as read-only HTML; the Markdown is reloaded into the editor after taking a block | Technical 7 |
| T30 | Interface language: Transloco with JSON files per language and ICU plurals, change without reload; Angular `$localize` discarded | Technical 8 |
| T31 | Language pack: `languages/<code>/` folder (`language.yaml`, `ui.json`, `profile.yaml`); adding a language requires no code; starting codes `fr`, `en-GB`, `en-US` | Technical 8 |
| T32 | Typography profile: YAML file (text rules and layout), global profiles in the application configuration, **copy embedded in the project**; tolerant reading | Technical 8 |
| T33 | Text rules: pure and idempotent function `applyTextRules`, protected zones, a plain hyphen at the start of a line never converted; used to "reapply the profile" and while typing | Technical 8 |
| T34 | Single repository with npm workspaces: `packages/core` (pure TypeScript), `packages/exchange` (Word, ePub, PDF), `apps/shell` (Electron), `apps/ui` (Angular) | Technical 9 |
| T35 | `core` never accesses the disk (ports); the main process owns disk, export and import; the interface goes through a narrow typed API via `contextBridge`; isolation and sandbox enabled; boundaries enforced by compilation (without DOM or Node types) and by `dependency-cruiser` | Technical 9 |
| T36 | Tests in three layers: Vitest (logic), Angular component tests, Playwright on Electron for a few critical journeys | Technical 9 |
| T37 | Distribution with electron-builder: AppImage, deb, rpm, NSIS, DMG; automatic updates out of the first version | Technical 9 |
| T38 | Tooling constraints: a single TypeScript version (6.0, imposed by Angular), Electron at an exact version, npm install scripts approved explicitly | Technical 9 |
| T39 | Phase 2: **asynchronous three-way** merge (base, my version, their version), without live co-writing; transport by a **server managed by WYON** (D96), optional, synchronisation by the author's tools remaining possible | Technical 10 |
| T40 | Format rules for merging: deterministic writing and only if modified; one paragraph per line; author and date on comments and notes; random identifiers; `.versions/` and `.exports/` local to each machine; note definitions **in order of first reference** (sorting by identifier is worse, measured) | Technical 10 |
| T41 | Synchronisation contract with two calls (`changesSince`, `put` with expected revision); merging happens in the client; local state: cursor and base per file | Technical 10 |
| T42 | Merge: text by paragraphs then by words (`node-diff3`), YAML by key and lists by identifier; a real overlap is an open conflict that destroys nothing; original text kept when nothing changes | Technical 10 |
| T43 | No dependency on clocks; conflicts resolved by the author; links converge through the consistency check | Technical 10 |
| T44 | End-to-end encryption: random project key, working keys by HKDF (AES-256-GCM and HMAC-SHA-256), password through Argon2id, **recovery key** given to the author; paths and contents sealed, opaque identifiers, identifier and blob binding by AAD | Technical 11 |
| T45 | Minimal server (fastify): accounts, key ring, `changes`, `put` with revision, size and quota limits; it holds no key; same merges and client as in T41, encryption as a layer | Technical 11 |
| T46 | Paid, non-self-hostable SaaS service (D97); sign-in and encryption secrets are distinct; TLS mandatory in production | Technical 11 |
| T47 | Open points: sharing and revocation between co-authors, data freshness (rollback), real accounts, operation, pricing and GDPR | Technical 11 |
