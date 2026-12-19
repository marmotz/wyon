import { Component, ViewEncapsulation } from '@angular/core';

/** A full-width table with light headers, as an attribute on `<table>`. The rows stay the caller's. */
@Component({
  selector: 'table[wyon-table]',
  template: '<ng-content />',
  encapsulation: ViewEncapsulation.None,
  styles: `
    table[wyon-table] { border-collapse: collapse; width: 100%; }
    :where([wyon-table]) th { text-align: left; font-weight: 400; padding: 0.25rem 0.5rem; }
  `,
})
export class Table {}
