import { Component, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { SHEET_TYPES, type SheetSummary, type SheetType } from '@wyon/core';
import { AppSettingsService } from '../core/settings/app-settings.service';
import { BibleStore } from './bible-store';
import { fold } from '../shell/palette/command-palette';

/** Bible: every sheet, filtered by type, text, status and tag. Opening a row goes to its editor. */
@Component({
  selector: 'wyon-sheet-list',
  imports: [RouterLink, RouterLinkActive, TranslocoPipe],
  template: `
    <section class="sheet-list" data-testid="sheet-list">
      <div class="list-head">
        <h1 class="grow">{{ 'nav.bible' | transloco }}</h1>
        <a class="icon-btn" routerLink="/bible/map" [title]="'bible.map' | transloco" [attr.aria-label]="'bible.map' | transloco" data-testid="to-map">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="7" r="2.5" /><circle cx="18" cy="6" r="2.5" /><circle cx="12" cy="18" r="2.5" /><path d="M8 8l3 8M16.5 8l-3.5 8M8.5 7h7" /></svg>
        </a>
        <button type="button" class="btn primary small-btn" (click)="creating.set(!creating())" data-testid="new-sheet">+ {{ 'cmd.sheet.new' | transloco }}</button>
      </div>

      @if (creating()) {
        <form class="create-form" (submit)="create($event)" data-testid="create-form">
          <select [attr.aria-label]="'sheet.type-label' | transloco" [value]="newType()" (change)="newType.set(typeOf($event))" data-testid="create-type">
            @for (type of types; track type) {
              <option [value]="type" [selected]="type === newType()">{{ 'sheet.type.' + type | transloco }}</option>
            }
          </select>
          <input type="text" [attr.aria-label]="'sheet.title' | transloco" [placeholder]="'sheet.title' | transloco" [value]="newTitle()" (input)="newTitle.set(text($event))" data-testid="create-title" />
          <button type="submit" class="btn primary" data-testid="create-submit">{{ 'sheet.create' | transloco }}</button>
        </form>
      }

      <input type="search" class="list-search" [attr.aria-label]="'bible.search' | transloco" [placeholder]="'bible.search' | transloco" [value]="query()" (input)="query.set(text($event))" data-testid="filter-text" />

      <details class="list-filters">
        <summary>{{ 'bible.filters' | transloco }}</summary>
        <div class="filters row wrap" role="group" [attr.aria-label]="'bible.filters' | transloco">
          @for (type of types; track type) {
            <button type="button" class="btn chip-btn" [attr.aria-pressed]="selectedTypes().has(type)" (click)="toggleType(type)" [attr.data-testid]="'filter-' + type">
              {{ 'sheet.type.' + type | transloco }} ({{ countOf(type) }})
            </button>
          }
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
      </details>

      <p class="muted small list-count" data-testid="sheet-count">{{ 'bible.count' | transloco: { count: filtered().length } }}</p>

      <div class="list-scroll" data-testid="sheet-rows">
        @for (group of groups(); track group.type) {
          <h2 class="group-title"><span>{{ 'sheet.type.' + group.type | transloco }}</span><span>{{ group.sheets.length }}</span></h2>
          <ul class="plain rows">
            @for (sheet of group.sheets; track sheet.id) {
              <li class="sheet-row" data-testid="sheet-row">
                <span class="avatar" aria-hidden="true">{{ initial(sheet.title) }}</span>
                <span class="row-text">
                  <a [routerLink]="['/bible/sheets', sheet.id]" routerLinkActive="active">{{ sheet.title || ('sheet.untitled' | transloco) }}</a>
                  <span class="muted small">{{ subtitle(sheet) }}</span>
                </span>
              </li>
            }
          </ul>
        } @empty {
          <p class="muted" data-testid="sheet-empty">{{ 'bible.empty' | transloco }}</p>
        }
      </div>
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

  /** The filtered sheets under their type, in the order of the types; a type with no sheet is left out. */
  protected readonly groups = computed(() => {
    const sheets = this.filtered();
    return this.types.map((type) => ({ type, sheets: sheets.filter((s) => s.type === type) })).filter((g) => g.sheets.length > 0);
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

  protected initial(title: string): string {
    return title.trim().charAt(0).toUpperCase() || '?';
  }

  /** Second line of a row: the status, else the tags, else the type. */
  protected subtitle(sheet: SheetSummary): string {
    const status = this.statuses().find((s) => s.id === sheet.status)?.label ?? sheet.status;
    if (status) {
      return status;
    }
    return sheet.tags.length > 0 ? sheet.tags.map((t) => `#${t}`).join(' ') : this.transloco.translate(`sheet.type.${sheet.type}`);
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
