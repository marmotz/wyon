import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, input } from '@angular/core';
import { parseMarkdown } from './markdown';

/** A changelog text, rendered through the template: never as HTML. */
@Component({
  selector: 'wyon-changelog-text',
  imports: [NgTemplateOutlet],
  template: `
    @for (block of blocks(); track $index) {
      @switch (block.kind) {
        @case ('p') {
          <p><ng-container *ngTemplateOutlet="inline; context: { $implicit: $any(block).segments }" /></p>
        }
        @case ('ul') {
          <ul>
            @for (item of $any(block).items; track $index) {
              <li><ng-container *ngTemplateOutlet="inline; context: { $implicit: item }" /></li>
            }
          </ul>
        }
        @case ('ol') {
          <ol>
            @for (item of $any(block).items; track $index) {
              <li><ng-container *ngTemplateOutlet="inline; context: { $implicit: item }" /></li>
            }
          </ol>
        }
      }
    }
    <ng-template #inline let-segments>@for (s of segments; track $index) {@if (s.code) {<code [class.strong]="s.bold">{{ s.text }}</code>} @else if (s.bold) {<strong>{{ s.text }}</strong>} @else {<span>{{ s.text }}</span>}}</ng-template>
  `,
  styles: `
    p, ul, ol { margin: 0.2rem 0; }
    .strong { font-weight: 700; }
  `,
})
export class ChangelogText {
  readonly text = input.required<string>();
  protected readonly blocks = computed(() => parseMarkdown(this.text()));
}
