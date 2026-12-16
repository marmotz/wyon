import { Component, ElementRef, computed, input, output, signal, viewChild } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

/**
 * Tags as removable chips with an inline field: Enter, comma or Tab (with some text typed) creates the tag,
 * Backspace on an empty field removes the last one, leaving the field creates what is typed.
 */
@Component({
  selector: 'wyon-tags-input',
  imports: [TranslocoPipe],
  template: `
    <div class="tags-input" (click)="field.focus()" data-testid="tags-box">
      @for (tag of tags(); track tag) {
        <span class="tag-chip" data-testid="tag-chip">
          {{ tag }}
          <button type="button" [attr.aria-label]="'sheet.remove-value' | transloco" (click)="remove(tag); $event.stopPropagation()" data-testid="tag-remove">&times;</button>
        </span>
      }
      <input
        #field
        type="text"
        class="tag-field"
        [attr.list]="listId"
        [attr.aria-label]="'sheet.tags' | transloco"
        [placeholder]="tags().length === 0 ? ('sheet.tags-hint' | transloco) : ''"
        [value]="draft()"
        (input)="draft.set(field.value)"
        (keydown)="onKey($event)"
        (blur)="commit()"
        data-testid="tags"
      />
      <datalist [id]="listId">
        @for (s of free(); track s) {
          <option [value]="s"></option>
        }
      </datalist>
    </div>
  `,
})
export class TagsInput {
  readonly tags = input<readonly string[]>([]);
  /** Tags already used elsewhere, offered while typing. */
  readonly suggestions = input<readonly string[]>([]);
  readonly tagsChange = output<string[]>();

  private readonly fieldRef = viewChild.required<ElementRef<HTMLInputElement>>('field');
  protected readonly draft = signal('');
  protected readonly listId = `tags-${Math.random().toString(36).slice(2, 8)}`;
  protected readonly free = computed(() => this.suggestions().filter((s) => !this.tags().includes(s)));

  protected onKey(event: KeyboardEvent): void {
    const text = this.draft().trim();
    if (event.key === 'Enter' || event.key === ',' || (event.key === 'Tab' && !event.shiftKey && text !== '')) {
      event.preventDefault();
      this.commit();
    } else if (event.key === 'Backspace' && this.draft() === '' && this.tags().length > 0) {
      this.tagsChange.emit(this.tags().slice(0, -1));
    }
  }

  protected commit(): void {
    const parts = this.draft().split(',').map((t) => t.trim().replace(/^#/, '')).filter((t) => t !== '');
    this.draft.set('');
    this.fieldRef().nativeElement.value = '';
    const next = [...this.tags()];
    for (const part of parts) {
      if (!next.includes(part)) {
        next.push(part);
      }
    }
    if (next.length !== this.tags().length) {
      this.tagsChange.emit(next);
    }
  }

  protected remove(tag: string): void {
    this.tagsChange.emit(this.tags().filter((t) => t !== tag));
  }
}
