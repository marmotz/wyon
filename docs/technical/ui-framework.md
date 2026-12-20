# Choice of the UI framework

Topic 2 bis of the [technical plan](README.md).

**Decision (T6): Angular. Decision (T7): Foblex Flow for the link map**, after the prototype below (code in `prototypes/link-map/`).

## Question

The author knows Angular much better than the other frameworks. React has the advantage of a richer ecosystem, notably React Flow for the link map (D60). Is there a sufficient equivalent in Angular?

## What matters

- **The text editor** (D69 to D77): Tiptap, built on ProseMirror, is "headless" and works with any framework. Community Angular bindings exist (ngx-tiptap, for Tiptap 3, which allows displaying Angular components in the editor). No major difference between React and Angular here.
- **The link map** (D60, D65): links drawn with the mouse between sheets, filters, hundreds of cards. This is what distinguishes WYON from form-based software.

## Angular equivalents of React Flow

Two serious Angular libraries stand out (research of 2026-12-15, features checked in their documentation).

### Foblex Flow (MIT)

- **Native Angular** library (standalone components, compatible with zoneless and server rendering).
- Nodes entirely modelled by Angular templates; connectors placed on the node itself or on one of its elements.
- Connection creation by drag, by click or with the keyboard; reassigning a connection; waypoints; resizing; alignment guides.
- Navigation: panning, zoom (wheel, pinch), minimap, fit to screen; rectangle and multiple selection.
- **Scale**: node virtualisation, render caching, background computations (optional).
- Automatic layout (Dagre, ELK), undo and redo (optional mode), optional keyboard accessibility.
- Your own state: the application owns the graph data.
- Reservation: smaller ecosystem than React Flow's, according to the comparison published by its own vendor.

### ng-diagram (Synergy Codes)

- Angular library based on signals. Nodes as Angular components, ports per side, connections by drag.
- **Virtualisation** for large diagrams (since version 1.0.0), minimap, rectangle selection.
- Documented performance recommendations (batched updates, lightweight OnPush components).
- Apache-2.0 licence (checked in the installed package, version 1.4.0).

### Others

- **ngx-graph** (Swimlane): rather **visualisation** with automatic layout than editing; Angular compatibility and repository activity to be checked.
- **rete.js** and others: not evaluated.

## Finding

The gap with React Flow is **narrower** than I had assumed: my previous opinion came from incomplete research. The central need (component nodes, links drawn with the mouse, zoom, selection, large graphs, minimap) is covered in Angular by at least two maintained libraries.

The main sources are each library's documentation and a comparison published by the Foblex Flow vendor, which is not independent.

## Points to check by testing (results in the next section)

- **Card-to-card link**: WYON links whole cards together, not specific ports. Both libraries work through connectors or ports; it must be confirmed that a connector placed on the whole card makes usage natural (drawing from any point of the card).
- **Hundreds of cards**: actual fluidity with virtualisation.
- **Filters**: hiding and showing cards according to a type, a text or a linked sheet.
- **Saving card positions** in the project files.

## Prototype results

Angular 22 application (`prototypes/link-map/`), two routes on the same data: 200 cards of 6 types, 300 links, a shared signal store (filters, positions saved in local storage until the project files exist). Versions tested: @foblex/flow 19.5.0 (MIT), ng-diagram 1.4.0 (Apache-2.0). Measurements in the built-in browser, 120 Hz screen, a single run: to be taken as an order of magnitude.

| Point | Foblex Flow | ng-diagram |
|---|---|---|
| Link from the whole card | Yes: the card body is the connector (source-target type), the title serves as the move handle. Link created by dragging from one card to another (200 then 201 links). | Yes: a port stretched over the whole card body, edges without port (floating). Link created by dragging (300 then 301). |
| 200 cards, 300 links | 198 ms on first display; wheel zoom: frames at 8.3 ms (median), 8.5 ms (95th percentile), 9.4 ms (max), 200 cards in the DOM. | 227 ms on first display; panning: 8.3 ms (median), 9.2 ms (95th percentile), 21 ms (max), about 130 cards in the DOM (virtualisation). |
| Filters by type, text, linked sheet | Yes: filtered cards leave the model, links follow. 7/200 cards shown for a linked sheet. | Yes: `hidden` flag set on the nodes, edges follow. 34/200 for the place type. |
| Saved positions | Yes, through the move-end event. | Yes, through `nodeDragEnded`. |
| Fit to screen | Works (`fitToScreen`). | **Disabled when virtualisation is active** (library warning): you have to choose between the two. |
| Source of truth | A single one: the template is built from the application store. | Two: the library model and the store, to be kept in sync (link creation, filters). |

### Pitfalls encountered

- **Foblex**: `<f-connection-for-create />` is **mandatory** to create a link by dragging (without it, no event, no error), although the documentation presents it as optional. The default theme draws connectors as a 20 px dot: to be overridden in CSS so that the whole card body is active.
- **ng-diagram**: the port style imposes a 4 px dot on one side: it must be overridden (`!important`) to cover the card. Port measurement warning at start-up (all expected, 0 measured): probably due to my stretched and transparent port, not confirmed; it coincides with the first display delay at 1000 cards. Wheel scrolling moves the view instead of zooming. Dragging near the top edge triggers automatic scrolling.
- Not verified: beyond 1000 cards, hand drawing on a touch screen, reassigning an existing link, link created at 1000 cards (tested at 200 only).

### Limit of the verification

Link and move were tested with the real mouse of the built-in browser, without automated end-to-end tests: the components of both maps have no tests (rendering depends on the browser layout). Unit tests cover the store, the filters and the saving of positions (14 tests).

### Test with 1000 cards (1500 links)

Same application, `?cards=1000`. Same method, a single run, indicative measurements.

| Measurement | Foblex Flow | ng-diagram |
|---|---|---|
| First display | 438 ms | 4,257 ms (port measurement delay, see pitfalls) |
| Zoom or pan: frame (median / 95th percentile / max) | 8.4 / 9.1 / 20.8 ms | 8.3 / 9.2 / 96 ms |
| Cards in the DOM | 1000 (everything is rendered) | about 250 to 330 (virtualisation) |
| "place" filter (167 cards, 51 links) | 67 ms to the next frame | 28 ms |

At 1000 cards, Foblex stays fluid without card virtualisation (only links are limited to the visible area, option enabled); ng-diagram has a slow first display and a 96 ms spike when panning. Not measured: very strong zoom-in with 1000 cards in the DOM on the Foblex side, memory used.

## Recommendation

**Angular confirmed, Foblex Flow retained** for the link map:

1. Both libraries pass the four points of the prototype with the same fluidity at 200 cards.
2. Foblex keeps the application as the owner of the data (a single source of truth), which matches readable project files (local, readable storage); ng-diagram requires synchronising two states.
3. Foblex allows fit to screen with the whole graph rendered; ng-diagram forces giving up virtualisation for that.
4. The 1000-card test confirms the choice: Foblex keeps 8.4 ms per frame and displays in 438 ms. ng-diagram remains plan B; beyond 1000 cards, Foblex will need to be checked again (it renders all the cards).
