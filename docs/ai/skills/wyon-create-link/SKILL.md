---
name: wyon-create-link
description: Link two WYON sheets, written on both sides, with an optional label for each side.
---

# Create a link between two sheets

Inputs: sheet A, sheet B, optionally a label seen from A and a label seen from B.

1. Find both files and read their `id`.
2. In A, add to the header `links`: `- to: <id of B>` (and `label: ...` if any).
3. In B, add to the header `links`: `- to: <id of A>` (and its own `label`).
4. If the key `links:` does not exist yet, create it in the header, above the body.
5. Never link a sheet to itself and never write the same link twice on one side.

```yaml
links:
  - to: p0ej9y9526xp
    label: sister of
```

Check: both files changed, each pointing at the other's identifier. A link on one side only is reported by WYON.

Finally, run the wyon-check-files skill on both sheets. Fix every problem your change introduced, run it again
until none is left, and tell the author about the problems that were already there without fixing them.
