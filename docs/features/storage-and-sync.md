# Storage and synchronisation (user view)

Functional approach only: what it changes for the author.

## Local, readable files

- Project data are **local files** that the author owns and controls.
- **Readable text** format rather than opaque binary. Intended benefits:
  - simple backups, the author's own way;
  - synchronisation with the tool of their choice if they wish;
  - readability by a human or by an external AI of their choice (see [ai-integration.md](ai-integration.md));
  - no lock-in (see [export.md](export.md)).
- Tolerant reading: an imperfect file must not become unreadable.

## Synchronisation

Use cases:
- A single author on several computers: a change on A shows up on B.
- Several co-authors (see [collaboration.md](collaboration.md)): each one's changes reach the others, with conflict handling.

Rules:
- **Not a priority** for a solo author: they can synchronise their files with their own tools.
- **Required as soon as working with several co-authors is offered**: merging and conflict handling depend on it.
- Neither "online required" nor "offline required": an option, never a constraint.

## Synchronisation server (D96)

WYON offers its **own synchronisation server**: signing in with an account is enough to find your project on several computers or share it with a co-author, without configuring a third-party tool. It stays **optional** (rule above): an author who prefers to synchronise their files themselves can still do so. This service is **paid** and **operated by WYON** (D97): it cannot be self-hosted and its protocol is not published. Manuscripts on it are **end-to-end encrypted**: WYON cannot read them, and a lost password is recovered with a **recovery key** given to the author. It is not a website: the application remains desktop only (D27).

Open points, to be handled separately in the technical phase: hosting, accounts, confidentiality of manuscripts (encryption), cost, availability.

## Unit of work

- One **project per work** (a short story, a novel, etc.).
- To keep in mind: a **library shareable between projects** for sagas and common universes. Not for the first version, but nothing must prevent it.
