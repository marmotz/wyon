import { DatePipe } from '@angular/common';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { SHEET_TYPES, type SheetType } from '@wyon/core';
import { CommandRegistry, type Command } from '../core/commands/command-registry';
import { InboxStore } from './inbox-store';

type Destination = SheetType | 'text';

/**
 * Inbox (inbox.md): classify capture notes into new sheets or texts. Three equivalent gestures (D64): drag a
 * note onto a destination, use the "classify as" toolbar, or run a palette command.
 */
@Component({
  selector: 'wyon-inbox',
  imports: [TranslocoPipe, DatePipe],
  template: `
    <section class="page inbox" data-testid="inbox">
      <h1>{{ 'nav.inbox' | transloco }}</h1>

      <div class="row wrap">
        <div class="tabs" role="tablist">
          <button type="button" role="tab" class="btn" [attr.aria-selected]="store.view() === 'inbox'" (click)="store.setView('inbox')" data-testid="tab-inbox">
            {{ 'inbox.tab.inbox' | transloco }} ({{ store.notes().length }})
          </button>
          <button type="button" role="tab" class="btn" [attr.aria-selected]="store.view() === 'trash'" (click)="store.setView('trash')" data-testid="tab-trash">
            {{ 'inbox.tab.trash' | transloco }} ({{ store.trash().length }})
          </button>
        </div>
        <input
          type="search"
          class="grow"
          [attr.aria-label]="'inbox.search' | transloco"
          [placeholder]="'inbox.search' | transloco"
          [value]="store.query()"
          (input)="store.search(value($event))"
          data-testid="inbox-search"
        />
        @if (store.view() === 'trash' && store.trash().length) {
          <button type="button" class="btn danger" (click)="store.emptyTrash()" data-testid="empty-trash">{{ 'inbox.empty-trash' | transloco }}</button>
        }
      </div>

      @if (store.lastResult(); as result) {
        <div class="banner" role="status" data-testid="classified">
          {{ (result.kind === 'sheet' ? 'inbox.classified.sheet' : 'inbox.classified.text') | transloco }}
          @if (result.noteKept) {
            <span class="muted">{{ 'inbox.classified.kept' | transloco }}</span>
          }
        </div>
      }

      <div class="split">
        <ul class="plain list notes" data-testid="note-list">
          @for (note of store.visible(); track note.id) {
            <li
              [class.selected]="note.id === store.selectedId()"
              [attr.draggable]="store.view() === 'inbox'"
              (dragstart)="dragging.set(note.id)"
              (dragend)="dragging.set(null)"
              data-testid="note"
            >
              <button type="button" class="btn ghost left block" (click)="store.select(note.id)" data-testid="note-open">
                <strong>{{ note.title || ('inbox.untitled' | transloco) }}</strong>
                <span class="muted small">{{ note.created | date: 'short' }}</span>
                <span class="excerpt small">{{ note.excerpt }}</span>
              </button>
            </li>
          } @empty {
            <li class="muted" data-testid="note-empty">{{ (store.view() === 'inbox' ? 'inbox.empty' : 'inbox.trash-empty') | transloco }}</li>
          }
        </ul>

        <div class="detail">
          @if (store.selected(); as note) {
            @if (store.view() === 'inbox') {
              <textarea
                class="note-area"
                [attr.aria-label]="'inbox.note' | transloco"
                [value]="store.body()"
                (input)="onEdit($event)"
                (select)="onSelect($event)"
                (keyup)="onSelect($event)"
                (mouseup)="onSelect($event)"
                data-testid="note-body"
              ></textarea>

              <fieldset class="classify">
                <legend>{{ 'inbox.classify-as' | transloco }}</legend>
                <div class="row wrap">
                  <select [attr.aria-label]="'inbox.destination' | transloco" [value]="destination()" (change)="destination.set(destinationValue($event))" data-testid="destination">
                    @for (type of types; track type) {
                      <option [value]="type" [selected]="type === destination()">{{ 'sheet.type.' + type | transloco }}</option>
                    }
                    <option value="text" [selected]="destination() === 'text'">{{ 'inbox.text' | transloco }}</option>
                  </select>
                  <input
                    type="text"
                    [attr.aria-label]="'inbox.new-title' | transloco"
                    [placeholder]="'inbox.new-title' | transloco"
                    [value]="title()"
                    (input)="title.set(value($event))"
                    data-testid="classify-title"
                  />
                  @if (destination() === 'text') {
                    <select [attr.aria-label]="'inbox.section' | transloco" [value]="section()" (change)="section.set(value($event))" data-testid="classify-section">
                      <option value="">{{ 'inbox.root' | transloco }}</option>
                      @for (s of store.sections(); track s.id) {
                        <option [value]="s.id">{{ '— '.repeat(s.depth) }}{{ s.title }}</option>
                      }
                    </select>
                  }
                  <button type="button" class="btn primary" (click)="classify(false)" data-testid="classify-note">{{ 'inbox.classify-note' | transloco }}</button>
                  <button type="button" class="btn" [disabled]="!store.selection()" (click)="classify(true)" data-testid="classify-selection">
                    {{ 'inbox.classify-selection' | transloco }}
                  </button>
                </div>
              </fieldset>

              <div class="row">
                <button type="button" class="btn danger" (click)="store.moveToTrash(note.id)" data-testid="trash-note">{{ 'inbox.trash' | transloco }}</button>
              </div>
            } @else {
              <pre class="note-preview" data-testid="trash-preview">{{ store.body() }}</pre>
              <div class="row">
                <button type="button" class="btn" (click)="store.restore(note.id)" data-testid="restore-note">{{ 'inbox.restore' | transloco }}</button>
                <button type="button" class="btn danger" (click)="store.deletePermanently(note.id)" data-testid="delete-note">{{ 'inbox.delete' | transloco }}</button>
              </div>
            }
          } @else {
            <p class="muted">{{ 'inbox.select' | transloco }}</p>
          }

          @if (store.view() === 'inbox') {
            <div class="dropzones" role="group" [attr.aria-label]="'inbox.drop' | transloco">
              <p class="muted small">{{ 'inbox.drop' | transloco }}</p>
              @for (type of types; track type) {
                <div
                  class="dropzone"
                  [class.over]="over() === type"
                  (dragover)="allow($event, type)"
                  (dragleave)="over.set(null)"
                  (drop)="drop($event, type)"
                  [attr.data-testid]="'drop-' + type"
                >
                  {{ 'sheet.type.' + type | transloco }}
                </div>
              }
              <div
                class="dropzone"
                [class.over]="over() === 'text'"
                (dragover)="allow($event, 'text')"
                (dragleave)="over.set(null)"
                (drop)="drop($event, 'text')"
                data-testid="drop-text"
              >
                {{ 'inbox.text' | transloco }}
              </div>
            </div>
          }
        </div>
      </div>
    </section>
  `,
})
export class Inbox {
  protected readonly store = inject(InboxStore);
  private readonly registry = inject(CommandRegistry);

  protected readonly types = SHEET_TYPES;
  protected readonly destination = signal<Destination>('character');
  protected readonly title = signal('');
  protected readonly section = signal('');
  protected readonly dragging = signal<string | null>(null);
  protected readonly over = signal<Destination | null>(null);

  constructor() {
    void this.store.refresh();
    const commands: Command[] = [
      ...SHEET_TYPES.map((type) => ({
        id: `inbox.classify.${type}`,
        labelKey: `cmd.inbox.classify.${type}`,
        groupKey: 'cmd.group.inbox',
        enabled: () => this.store.view() === 'inbox' && this.store.selectedId() !== null,
        run: () => void this.store.classify({ kind: 'sheet', type }).then(() => undefined),
      })),
      {
        id: 'inbox.classify.text',
        labelKey: 'cmd.inbox.classify.text',
        groupKey: 'cmd.group.inbox',
        enabled: () => this.store.view() === 'inbox' && this.store.selectedId() !== null,
        run: () => void this.store.classify({ kind: 'text' }).then(() => undefined),
      },
      {
        id: 'inbox.trash',
        labelKey: 'cmd.inbox.trash',
        groupKey: 'cmd.group.inbox',
        enabled: () => this.store.view() === 'inbox' && this.store.selectedId() !== null,
        run: () => {
          const id = this.store.selectedId();
          if (id) void this.store.moveToTrash(id);
        },
      },
    ];
    const dispose = this.registry.register(...commands);
    inject(DestroyRef).onDestroy(() => {
      dispose();
      void this.store.flush();
    });
  }

  protected value(event: Event): string {
    return (event.target as HTMLInputElement | HTMLSelectElement).value;
  }

  protected destinationValue(event: Event): Destination {
    return this.value(event) as Destination;
  }

  protected onEdit(event: Event): void {
    this.store.edit(this.value(event));
  }

  protected onSelect(event: Event): void {
    const area = event.target as HTMLTextAreaElement;
    this.store.setSelection(area.selectionStart, area.selectionEnd);
  }

  protected async classify(selectionOnly: boolean): Promise<void> {
    await this.run(this.destination(), selectionOnly ? true : false, this.store.selectedId());
  }

  protected allow(event: Event, destination: Destination): void {
    event.preventDefault();
    this.over.set(destination);
  }

  protected async drop(event: Event, destination: Destination): Promise<void> {
    event.preventDefault();
    const id = this.dragging();
    this.over.set(null);
    this.dragging.set(null);
    if (id !== null) {
      await this.run(destination, false, id);
    }
  }

  private async run(destination: Destination, useSelection: boolean, id: string | null): Promise<void> {
    const title = this.title().trim();
    const named = title === '' ? {} : { title };
    const result =
      destination === 'text'
        ? await this.store.classify({ kind: 'text', ...named, ...(this.section() === '' ? {} : { parentId: this.section() }) }, id, useSelection)
        : await this.store.classify({ kind: 'sheet', type: destination, ...named }, id, useSelection);
    if (result) {
      this.title.set('');
    }
  }
}
