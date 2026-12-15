/**
 * jsdom has no layout engine: ProseMirror asks ranges for their client rects when it scrolls the cursor into view.
 * Empty answers are enough for the tests; in a browser the real ones are used.
 */
const range = Range.prototype as unknown as { getClientRects?: () => unknown[]; getBoundingClientRect?: () => unknown };
range.getClientRects ??= () => [];
range.getBoundingClientRect ??= () => ({ x: 0, y: 0, top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0, toJSON: () => ({}) });
