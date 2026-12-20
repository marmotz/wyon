# Synchronisation and co-writing

Topic 10 of the [technical plan](README.md). Functional: D21, D26, D96. Prototype: `prototypes/sync/` (34 tests). **Decisions: T39 to T43.**

## Model (T39)

**Asynchronous three-way merge**: base (last synchronised version), my version, their version. No live co-writing. The WYON server (D96) only stores, numbers and authenticates; **all merging happens in the client**. This makes end-to-end encryption possible later (the server never reads the text), without changing the protocol.

## Client-server contract (T41)

`SyncRemote` interface, only two calls:

- `changesSince(cursor)`: the latest state of each file modified since the cursor, and the new cursor.
- `put(path, content | null, expectedRevision)`: compare-and-swap. Refused if the file has changed since; `null` = deletion (marker).

An in-memory server (`MemoryRemote`) fulfils this contract, with fault injection. The client memorises per file the synchronised revision and content (the base), and the cursor; this state is persistent (resume after restart tested). Loop: fetch, merge, send; if the server refuses (someone got in first), start again (8 rounds at most).

Tested guarantees: nothing is resent if nothing has changed; a response lost after acceptance duplicates nothing (same content = success); a network failure leaves local files intact; `.versions/`, `.exports/` and any hidden folder are never sent.

## Merge (T42)

| File | Method |
|---|---|
| Text and sheet, body | `node-diff3` 4.0.0 (MIT) by lines (one paragraph per line), then by words in paragraphs touched on both sides; false collision (same change) ignored |
| YAML header, `wyon.yaml` | By key; lists of objects by `id` or `to` (links: additions on both sides kept); simple lists (`plan.yaml`) three-way |
| Unreadable | Fall back to text merge (tolerant reading, T12) |

- **Nothing is lost silently.** A real overlap (same word changed in two ways, key modified versus deleted, paragraph deleted versus modified) becomes an **open conflict** carrying base, my version and their version; the local file and the server stay intact until the author decides (`resolve`). An open conflict follows newer remote versions.
- **No reformatting:** when the merge changes nothing on one side, its original text is kept (YAML comments, spaces).
- Random test: 300 merges of distinct paragraphs, identical result in both orders; 40 rounds with 3 clients in random order converge to the same file without loss.

## Measurement: sorting of notes (corrects T40)

Six paragraphs, each with a note; two authors each add a note to different paragraphs (300 cases, random identifiers).

| Note definitions | `git merge-file` (lines) | `mergeText` |
|---|---|---|
| Order of first reference (T15) | 100 / 300 conflicts | **0 / 300** |
| Sorted by identifier | 168 / 300 | 102 / 300 |

**Sorting by identifier is worse**: it groups both authors' insertions into the same lines. We **keep the order of first reference**; the sorting proposed in T40 is abandoned. The gain comes from the word-level merge, not from the format.

## What the format must guarantee (T43)

Deterministic writing and only if the content changes; one paragraph per line; comments and notes with author and date; **random** note and element identifiers (sequential counters would collide between authors); links always in both sheets, final convergence going through the consistency check (test: links added on both sides on three sheets converge).

## Limits and not done

- **Real server**: accounts, hosting, encryption, subscription, legal: topic 11.
- **Conflict screens** (comparison, choice per chunk): not done; the word-diff engine of `prototypes/versions` will suit it. `resolve` takes the final content.
- **Simultaneous creation** of the same path: merge with an empty base, in practice two copies concatenated or in conflict; paths containing the identifier avoid the case.
- **Renaming or moving** a file: seen as deletion plus creation; not handled.
- **Atomic local writing** and a lock between WYON and an external tool that modifies the folder at the same time: not handled.
- **Large files** (images): the protocol carries text; binaries need another transport.
- **Clocks**: no dependency (revisions numbered by the server).
- Merge of `plan.yaml`: a concurrent reordering gives a conflict; no finer position merge.
