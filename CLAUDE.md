# Project conventions

## Changesets

- One changeset per change: `node scripts/changeset.mjs add`, with the texts in `en` and `fr` written for the users (`--type none` when they see no effect). Format in `.changeset/README.md`.
- Never edit `CHANGELOG.md`, `CHANGELOG.fr.md` or `apps/ui/src/app/changelog/journal.generated.ts` by hand.

## UI components

- Build the UI from the shared components in `apps/ui/src/app/shared/ui/`. Do not restyle a control page by page.
- Never use a native `<select>` or write an ad hoc dropdown. Use the catalogue below.
- Never write a text button or an ad hoc icon button to remove a row. Use `wyon-delete-button`.
- A genuinely new case becomes a variant or a new component of the catalogue, never page-level markup or CSS.
- Never wrap a `wyon-select` (or any select of the catalogue) in a `<label>`: a click on an option bubbles to the label, which forwards it to the trigger and re-opens the list. Use a `<div wyon-field [label]="...">` and pass `[label]` to the select for accessibility.
- Keep this catalogue up to date when a component is added or removed. There is no automated check.

### Page catalogue

| Component | Use |
|-----------|-----|
| `wyon-page-header` | Every `<h1>`: `heading`, `hint`, projected actions with the `actions` flag (`compact` for the head of a side list). |
| `wyon-empty` | Attribute on the `<p>` or `<li>` of every "nothing to show" or "pick something" message. |
| `wyon-tooltip` | Hint shown at once on hover (never `title` when it must be immediate): `text`, `x`, `y` in a positioned parent, `align`. |
| `wyon-toggle-all` | The "collapse all / expand all" button: `expanded`, `testId`, `toggled`. |

### Icon catalogue

| Component | Use |
|-----------|-----|
| `wyon-icon` | Attribute on a native `<svg>`, never a hand-written path: `name` (shape of `ICONS` in `icon.ts`) or `d` (navigation and sheet type icons), `thickness`, `shade`. Size and colour come from the context. Add a new shape to `ICONS`. |

### Search catalogue

| Component | Use |
|-----------|-----|
| `wyon-suggest` | Suggestions under a free text `<input>` (projected): `suggestions`; picking fires `input` and `change` on the field. Never a native `<datalist>`. |
| `wyon-autocomplete` | Every search field with keyboard suggestions: `items`, `label`, `query`, `chosen`, row content in `<ng-template let-item>`; flags `popup` (list floating under the field, in a positioned parent), `large`; `emptyText` for the in-flow list. |

### Window catalogue

| Component | Use |
|-----------|-----|
| `wyon-dialog` | Every modal window: `label`, `testId` (backdrop), `closed`. It gives every window the same width, padding and title spacing (project a `<h2>` first). A row of answer buttons takes the class `dialog-actions`. Rendered by the parent while open; mark the field to focus with `data-autofocus`. It handles Escape, the backdrop click and the focus. |
| `wyon-confirm` | Confirmation of a destructive action, a popover under its trigger: `message`, `confirmLabel`, `testId`, `confirmed`, `open(anchor)`. |
| `wyon-context-menu` | Floating menu at `x`, `y`; projected `wyon-button` entries, `closed` on any click or Escape. |

### Field catalogue

| Component | Use |
|-----------|-----|
| `wyon-field` | Attribute on a native `<label>` (around an input or textarea) or a `<div>` (around a select): `label`, `for` (caption as a `<label>` of that id), `hint`, `error`; flags `spaced` (sheet fields), `inline` (tool bars), `side` (setting rows of a card with `container-type: inline-size`: caption and hint left, control right). |
| `wyon-title-field` | The editable title of a sheet, section or text: `value`, `label`, `placeholder`, `testId`, `valueChange` (while typing), `committed`; flag `readOnly`. Never a hand-written title input. |
| `wyonDate` pipe | Every timestamp shown in a template, in the interface language. In TypeScript use `formatTimestamp(iso, transloco)` of `date-format.ts`. Never Angular's `DatePipe` or `toLocale*String`. |
| `wyon-date-field` | Every date: `value` in the stored form, `inputId`, `testId`, `valueChange` (while typing), `committed` (leaving the field or picking). Never a bare `<input type="date">`; format and parsing are in `date-format.ts`. |
| `wyon-checkbox` | Every checkbox: projected text, `checked`, `indeterminate`, `disabled`, `ariaLabel`, `testId`, `checkedChange`; flags `row`, `small`, `chip`, `stacked`. Never a bare `<input type="checkbox">`. |

### Chip catalogue

| Component | Use |
|-----------|-----|
| `wyon-chip` | Attribute on a `<span>` or `<li>`: every pill label. `tone` (`neutral`, `danger`), `hash` (tags); `removable` with `removeLabel`, `removeTestId`, `removed`: every removable pill (tag, linked sheet, arc) gets the same accent look and round cross, with nothing to choose. On a `<button>` with `removable` and `kind` it is an active filter chip. |
| `wyon-status-chip` | Attribute for a progress status chip: `color` is the status colour id. |

### Tab catalogue

| Component | Use |
|-----------|-----|
| `wyon-tabs` | Every tab list: `items` (`id`, `label`, `testId`, `closeLabel`), `active`, `label`, `variant` (`document` bar of open texts, `views` buttons), `picked`, `closed`; `reorderable` with `moved` (`id`, final `index`) to drag the tabs of the `document` bar. Arrows, Home and End move and select. |

### Card and callout catalogue

| Component | Use |
|-----------|-----|
| `wyon-card` | Attribute for every bordered surface. `variant`: `box` (default, padded block), `plain` (frame only, the context sets the padding), `interactive` (large choice or shortcut on a `<a>` or `<button>`). |
| `wyon-callout` | Attribute for every message block. `variant`: `info` (default), `warn`, `toast` (floating notice), `error` (notice in the danger colour). |

### List and table catalogue

| Component | Use |
|-----------|-----|
| `wyon-list` | Attribute on every `<ul>` without bullets. `variant`: `plain` (default), `lines` (separated rows, `li.selected`), `tree` (plan tree). `li.tree-row` is the indented row of a tree. A removable row keeps the `deletable` class. |
| `wyon-table` | Attribute on a data `<table>`. |

### Button catalogue

| Component | Use |
|-----------|-----|
| `wyon-button` | Attribute on a native `<button>` or `<a>`. `variant`: `default`, `primary`, `ghost`, `danger`, `ghost-danger`, `link`; `size`: `md`, `sm`; flags `icon` (single SVG, needs an `aria-label`), `left`, `block`. |
| `wyon-delete-button` | Icon-only red trash button (hover background) for every "remove this row" action; never a text "Supprimer" button. Put it as a direct child of a row with the `deletable` class so the row turns red on hover. |

### Dropdown catalogue

| Component | Use |
|-----------|-----|
| `wyon-select-shell` | Common base: trigger, popover list, keyboard, `multiple` and `bare` modes. |
| `wyon-select` | Single choice with options, `placeholder` and `emptyLabel` for the empty value. |
| `wyon-multi-select` | Multiple choice. `searchLabel` (and `emptyText`) adds a search field on a long list. |
| `wyon-status-select` | Status choice (colour dot). |
| `wyon-color-select` | Colour choice. |
| `wyon-type-select` | Sheet type choice (also used with the `bare` trigger). |

In tests, use `chooseOption` and `selectedValue` from `apps/ui/src/testing/harness.ts` (and `chooseOption` from `apps/shell/e2e/support.ts` for e2e).
