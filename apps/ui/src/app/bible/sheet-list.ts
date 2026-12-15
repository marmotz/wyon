import { Component, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { SHEET_TYPES, type SheetType } from '@wyon/core';
import { AppSettingsService } from '../core/settings/app-settings.service';
import { BibleStore } from './bible-store';
import { fold } from '../shell/palette/command-palette';

/** Bible: every sheet, filtered by type, text, status and tag. Opening a row goes to its editor. */
@Component({
  selector: 'wyon-sheet-list',
  imports: [RouterLink, TranslocoPipe],
  template: `
    <section class="page" data-testid="sheet-list">
      <div class="row wrap">
        <h1 class="grow">{{ 'nav.bible' | transloco }}</h1>
        <a class="btn" routerLink="/bible/map" data-testid="to-map">{{ 'bible.map' | transloco }}</a>
        <button type="button" class="btn primary" (click)="creating.set(!creating())" data-testid="new-sheet">{{ 'cmd.sheet.new' | transloco }}</button>
      </div>

      @if (creating()) {
        <form class="box row wrap" (submit)="create($event)" data-testid="create-form">
          <select [attr.aria-label]="'sheet.type-label' | transloco" [value]="newType()" (change)="newType.set(typeOf($event))" data-testid="create-type">
            @for (type of types; track type) {
              <option [value]="type" [selected]="type === newType()">{{ 'sheet.type.' + type | transloco }}</option>
            }
          </select>
          <input type="text" class="grow" [attr.aria-label]="'sheet.title' | transloco" [placeholder]="'sheet.title' | transloco" [value]="newTitle()" (input)="newTitle.set(text($event))" data-testid="create-title" />
          <button type="submit" class="btn primary" data-testid="create-submit">{{ 'sheet.create' | transloco }}</button>
        </form>
      }

      <div class="filters row wrap" role="group" [attr.aria-label]="'bible.filters' | transloco">
        @for (type of types; track type) {
          <button
            type="button"
            class="btn chip-btn"
            [attr.aria-pressed]="selectedTypes().has(type)"
            (click)="toggleType(type)"
            [attr.data-testid]="'filter-' + type"
          >
            {{ 'sheet.type.' + type | transloco }} ({{ countOf(type) }})
          </button>
        }
        <input type="search" [attr.aria-label]="'bible.search' | transloco" [placeholder]="'bible.search' | transloco" [value]="query()" (input)="query.set(text($event))" class="grow" data-testid="filter-text" />
        <select [attr.aria-label]="'sheet.status' | transloco" (change)="status.set(text($event))" data-testid="filter-status">
          <option value="">{{ 'bible.any-status' | transloco }}</option>
          @for (s of statuses(); track s.id) {
            <option [value]="s.id" [selected]="status() === s.id">{{ s.label }}</option>
          }
        </select>
        <select [attr.aria-label]="'sheet.tags' | transloco" (change)="tag.set(text($event))" data-testid="filter-tag">
          <option value="">{{ 'bible.any-tag' | transloco }}</option>
          @for (t of allTags(); track t) {
            <option [value]="t" [selected]="tag() === t">{{ t }}</option>
          }
        </select>
        <button type="button" class="btn ghost" (click)="reset()" data-testid="filter-reset">{{ 'bible.reset' | transloco }}</button>
      </div>

      <p class="muted" data-testid="sheet-count">{{ 'bible.count' | transloco: { count: filtered().length } }}</p>

      <ul class="plain list" data-testid="sheet-rows">
        @for (sheet of filtered(); track sheet.id) {
          <li class="row" data-testid="sheet-row">
            <a class="grow" [routerLink]="['/bible/sheets', sheet.id]">{{ sheet.title || ('sheet.untitled' | transloco) }}</a>
            <span class="chip">{{ 'sheet.type.' + sheet.type | transloco }}</span>
            @if (sheet.status) {
              <span class="chip">{{ sheet.status }}</span>
            }
            @for (t of sheet.tags; track t) {
              <span class="chip tag">{{ t }}</span>
            }
          </li>
        } @empty {
          <li class="muted" data-testid="sheet-empty">{{ 'bible.empty' | transloco }}</li>
        }
      </ul>
    </section>
  `,
})
export class SheetList {
  protected readonly store = inject(BibleStore);
  private readonly settings = inject(AppSettingsService);
  private readonly transloco = inject(TranslocoService);
  private readonly router = inject(Router);

  /** `?new=1` opens the creation form (palette command). */
  readonly requestNew = input<string | undefined>(undefined, { alias: 'new' });

  protected readonly types = SHEET_TYPES;
  protected readonly creating = signal(false);
  protected readonly newType = signal<SheetType>('character');
  protected readonly newTitle = signal('');
  protected readonly selectedTypes = signal<ReadonlySet<string>>(new Set());
  protected readonly query = signal('');
  protected readonly status = signal('');
  protected readonly tag = signal('');

  protected readonly statuses = computed(() =>
    this.settings.settings().statuses.map((s) => ({ id: s.id, label: s.name ?? this.transloco.translate(`status.${s.id}`) })),
  );
  protected readonly allTags = computed(() => [...new Set(this.store.sheets().flatMap((s) => s.tags))].sort());

  protected readonly filtered = computed(() => {
    const types = this.selectedTypes();
    const needle = fold(this.query()).trim();
    return this.store
      .sheets()
      .filter(
        (s) =>
          (types.size === 0 || types.has(s.type)) &&
          (needle === '' || fold(s.title).includes(needle) || s.tags.some((t) => fold(t).includes(needle))) &&
          (this.status() === '' || s.status === this.status()) &&
          (this.tag() === '' || s.tags.includes(this.tag())),
      )
      .sort((a, b) => a.title.localeCompare(b.title));
  });

  constructor() {
    void this.store.load();
    queueMicrotask(() => {
      if (this.requestNew() === '1') {
        this.creating.set(true);
      }
    });
  }

  protected text(event: Event): string {
    return (event.target as HTMLInputElement | HTMLSelectElement).value;
  }

  protected typeOf(event: Event): SheetType {
    return this.text(event) as SheetType;
  }

  protected countOf(type: string): number {
    return this.store.sheets().filter((s) => s.type === type).length;
  }

  protected toggleType(type: string): void {
    this.selectedTypes.update((set) => {
      const next = new Set(set);
      if (!next.delete(type)) {
        next.add(type);
      }
      return next;
    });
  }

  protected reset(): void {
    this.selectedTypes.set(new Set());
    this.query.set('');
    this.status.set('');
    this.tag.set('');
  }

  protected async create(event: Event): Promise<void> {
    event.preventDefault();
    const title = this.newTitle().trim();
    const sheet = await this.store.create({ type: this.newType(), ...(title === '' ? {} : { title }) });
    if (sheet) {
      this.newTitle.set('');
      this.creating.set(false);
      await this.router.navigate(['/bible/sheets', sheet.id]);
    }
  }
}
