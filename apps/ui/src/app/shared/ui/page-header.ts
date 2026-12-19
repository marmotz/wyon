import { Component, booleanAttribute, input } from '@angular/core';

/**
 * Title of a page: `heading`, an optional `hint` under it, and the actions of the page projected beside it.
 * `actions` puts title and projected content on one row; `compact` is the head of a side list.
 */
@Component({
  selector: 'wyon-page-header',
  host: { style: 'display: contents' },
  template: `
    @if (actions() || compact()) {
      <div [class]="compact() ? 'list-head' : 'row wrap'">
        <h1 class="grow">{{ heading() }}</h1>
        <ng-content />
      </div>
    } @else {
      <h1>{{ heading() }}</h1>
    }
    @if (hint()) {
      <p class="muted small">{{ hint() }}</p>
    }
  `,
})
export class PageHeader {
  readonly heading = input.required<string>();
  readonly hint = input('');
  readonly actions = input(false, { transform: booleanAttribute });
  readonly compact = input(false, { transform: booleanAttribute });
}
