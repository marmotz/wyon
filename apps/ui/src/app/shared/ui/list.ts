import { Component, ViewEncapsulation, input } from '@angular/core';

export type ListVariant = 'plain' | 'lines' | 'tree';

/**
 * A list without bullets, as an attribute so that the items stay the caller's. `lines` separates the rows with a rule
 * and highlights `li.selected`; `tree` is the plan tree. `li.tree-row` is the indented row of a tree, in any variant.
 * The styles are not encapsulated (they target the caller's items); `:where` keeps them as weak as a class rule, so
 * that a context can still override them.
 */
@Component({
  selector: '[wyon-list]',
  template: '<ng-content />',
  encapsulation: ViewEncapsulation.None,
  host: { '[attr.data-variant]': 'variant() === "plain" ? null : variant()' },
  styles: `
    :where([wyon-list]) { list-style: none; margin: 0; padding: 0; }

    :where([wyon-list])[data-variant='lines'] > li { padding: 0.6rem 0.4rem; border-bottom: 1px solid var(--border); }
    :where([wyon-list])[data-variant='lines'] > li.selected { background: var(--accent-soft); border-radius: var(--radius); }
    :where([wyon-list])[data-variant] a { text-decoration: none; color: var(--text); font-weight: 500; }
    :where([wyon-list])[data-variant] a:hover { color: var(--accent); }

    :where([wyon-list])[data-variant='tree'] { margin: 0.75rem 0; }
    .tree-row { display: flex; align-items: center; gap: 0.4rem; padding: 0.3rem 0.5rem; border-radius: var(--radius); border: 1px solid transparent; cursor: pointer; position: relative; }
    .tree-row:hover { background: var(--surface-2); }
    .tree-row.selected { background: var(--accent-soft); border-color: transparent; }
    .tree-row.section > .title { font-weight: 700; }
    .tree-row.dragging { opacity: 0.4; }
    /* A straight line at the depth the node would land; a frame when it goes into a section. */
    .tree-row.drop-before::before, .tree-row.drop-after::after { content: ''; position: absolute; left: var(--indent, 0.5rem); right: 0.5rem; height: 3px; background: var(--accent); pointer-events: none; }
    .tree-row.drop-before::before { top: -3px; }
    .tree-row.drop-after::after { bottom: -3px; }
    .tree-row.drop-inside { outline: 2px solid var(--accent); outline-offset: -2px; background: var(--accent-soft); }
    .tree-row.drop-parent { border: 1px dashed var(--accent); background: var(--accent-soft); }
  `,
})
export class List {
  readonly variant = input<ListVariant>('plain');
}
