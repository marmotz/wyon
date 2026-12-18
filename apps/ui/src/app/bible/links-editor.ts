import { Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { Select, type SelectOption } from '../shared/ui/select';
import { SheetPanelService } from '../shell/panel/sheet-panel.service';
import { BibleStore } from './bible-store';

/** Links of one sheet: create (written on both sides, T16), name, remove, follow. */
@Component({
  selector: 'wyon-links-editor',
  imports: [RouterLink, TranslocoPipe, Select],
  template: `
    <section class="links-editor" [attr.aria-label]="'sheet.links' | transloco" data-testid="links-editor">
      <h2>{{ 'sheet.links' | transloco }}</h2>
      <ul class="plain list" data-testid="link-rows">
        @for (link of links(); track link.to) {
          <li class="row wrap link-row" data-testid="link-row">
            <button
              type="button"
              class="btn ghost icon-btn"
              [title]="'sheet.link-open-panel' | transloco"
              [attr.aria-label]="'sheet.link-open-panel' | transloco"
              (click)="panel.open(link.to)"
              data-testid="link-panel"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 5h6v6M19 5l-8 8M17 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h4" /></svg>
            </button>
            <a [routerLink]="['/bible/sheets', link.to]" class="grow">{{ titleOf(link.to) }}</a>
            <input
              type="text"
              [attr.aria-label]="'sheet.link-label' | transloco"
              [placeholder]="'sheet.link-label' | transloco"
              [value]="link.label ?? ''"
              (change)="relabel(link.to, $event)"
              data-testid="link-label"
            />
            <button
              type="button"
              class="btn ghost icon-btn danger-icon"
              [title]="'sheet.link-remove' | transloco"
              [attr.aria-label]="'sheet.link-remove' | transloco"
              (click)="remove(link.to)"
              data-testid="link-remove"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" /></svg>
            </button>
          </li>
        } @empty {
          <li class="muted">{{ 'sheet.no-links' | transloco }}</li>
        }
      </ul>
      <div class="row wrap link-add">
        <wyon-select [label]="'sheet.link-add' | transloco" [options]="candidateOptions()" [value]="target()" [placeholder]="'sheet.link-add' | transloco" (picked)="target.set($event)" testId="link-target" />
        <input type="text" [attr.aria-label]="'sheet.link-label' | transloco" [placeholder]="'sheet.link-label' | transloco" [value]="newLabel()" (input)="newLabel.set(value($event))" data-testid="link-new-label" />
        <button type="button" class="btn" [disabled]="target() === ''" (click)="add()" data-testid="link-add">{{ 'sheet.link-create' | transloco }}</button>
      </div>
    </section>
  `,
})
export class LinksEditor {
  readonly sheetId = input.required<string>();
  protected readonly store = inject(BibleStore);
  protected readonly panel = inject(SheetPanelService);

  protected readonly target = signal('');
  protected readonly newLabel = signal('');

  protected readonly links = computed(() => this.store.details()[this.sheetId()]?.links ?? []);
  protected readonly candidates = computed(() => {
    const linked = new Set(this.links().map((l) => l.to));
    return this.store.sheets().filter((s) => s.id !== this.sheetId() && !linked.has(s.id));
  });

  protected readonly candidateOptions = computed<SelectOption[]>(() => this.candidates().map((s) => ({ id: s.id, label: s.title || s.id })));

  protected value(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  protected titleOf(id: string): string {
    return this.store.byId().get(id)?.title || id;
  }

  protected async add(): Promise<void> {
    const label = this.newLabel().trim();
    if (await this.store.link(this.sheetId(), this.target(), label === '' ? undefined : { fromA: label })) {
      this.target.set('');
      this.newLabel.set('');
    }
  }

  protected async relabel(to: string, event: Event): Promise<void> {
    const label = this.value(event).trim();
    await this.store.link(this.sheetId(), to, { fromA: label === '' ? null : label });
  }

  protected async remove(to: string): Promise<void> {
    await this.store.unlink(this.sheetId(), to);
  }
}
