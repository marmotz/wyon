import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { filter, map, startWith } from 'rxjs';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { SHEET_TYPES, type SheetSummary, type SheetType } from '@wyon/core';
import { AppSettingsService } from '../core/settings/app-settings.service';
import { BibleStore } from './bible-store';
import { CollapsedTypes } from './collapsed-types';
import { SheetFilters } from './sheet-filters';
import { TypeMultiSelect } from './type-multi-select';
import { TypeSelect } from './type-select';
import { fold } from '../shell/palette/command-palette';

interface ActiveFilter {
  kind: 'type' | 'status' | 'tag' | 'text';
  value: string;
  label: string;
}

/** Bible: every sheet, filtered by type, text, status and tag. Opening a row goes to its editor. */
@Component({
  selector: 'wyon-sheet-list',
  imports: [RouterLink, RouterLinkActive, TranslocoPipe, TypeMultiSelect, TypeSelect],
  template: `
    <section class="sheet-list" data-testid="sheet-list">
      <div class="list-head">
        <h1 class="grow">{{ 'nav.bible' | transloco }}</h1>
        <button type="button" class="btn primary small-btn" (click)="creating.set(!creating())" data-testid="new-sheet">+ {{ 'cmd.sheet.new' | transloco }}</button>
      </div>

      @if (creating()) {
        <form class="create-form" (submit)="create($event)" data-testid="create-form">
          <wyon-type-select [types]="types" [label]="'sheet.type-label' | transloco" [(value)]="newType" />
          <input type="text" [attr.aria-label]="'sheet.title' | transloco" [placeholder]="'sheet.title' | transloco" [value]="newTitle()" (input)="newTitle.set(text($event))" data-testid="create-title" />
          <button type="submit" class="btn primary" data-testid="create-submit">{{ 'sheet.create' | transloco }}</button>
        </form>
      }

      <input type="search" class="list-search" [attr.aria-label]="'bible.search' | transloco" [placeholder]="'bible.search' | transloco" [value]="query()" (input)="query.set(text($event))" data-testid="filter-text" />

      <div class="filter-chips" data-testid="filter-chips">
        @for (f of activeFilters(); track f.kind + f.value) {
          <button type="button" class="filter-chip" [attr.aria-label]="'bible.remove-filter' | transloco: { label: f.label }" (click)="removeFilter(f)" [attr.data-testid]="'filter-chip-' + f.kind">
            <span>{{ f.label }}</span>
            <span aria-hidden="true">&times;</span>
          </button>
        }
        @if (activeFilters().length > 0) {
          <button type="button" class="btn ghost small-btn" (click)="reset()" data-testid="filter-reset">{{ 'bible.reset' | transloco }}</button>
        }
      </div>

      <details class="list-filters">
        <summary>{{ 'bible.filters' | transloco }}</summary>
        <div class="filter-grid" role="group" [attr.aria-label]="'bible.filters' | transloco">
          <span class="muted small">{{ 'bible.types' | transloco }}</span>
          <wyon-type-multi-select [types]="types" [label]="'bible.types' | transloco" [counts]="typeCounts()" [(value)]="selectedTypes" />
          <label class="muted small" for="filter-status">{{ 'sheet.status' | transloco }}</label>
          <select id="filter-status" (change)="status.set(text($event))" data-testid="filter-status">
            <option value="">{{ 'bible.any-status' | transloco }}</option>
            @for (s of statuses(); track s.id) {
              <option [value]="s.id" [selected]="status() === s.id">{{ s.label }}</option>
            }
          </select>
          <label class="muted small" for="filter-tag">{{ 'sheet.tags' | transloco }}</label>
          <select id="filter-tag" (change)="tag.set(text($event))" data-testid="filter-tag">
            <option value="">{{ 'bible.any-tag' | transloco }}</option>
            @for (t of allTags(); track t) {
              <option [value]="t" [selected]="tag() === t">{{ t }}</option>
            }
          </select>
        </div>
      </details>

      <p class="muted small list-count" data-testid="sheet-count">{{ 'bible.count' | transloco: { count: filtered().length } }}</p>

      @if (groups().length > 0) {
        <div class="list-toggle-all">
          <button type="button" class="btn ghost small-btn" (click)="toggleAll()" data-testid="toggle-all-groups">
            {{ (anyExpanded() ? 'bible.collapse-all' : 'bible.expand-all') | transloco }}
          </button>
        </div>
      }

      <div class="list-scroll" data-testid="sheet-rows">
        @for (group of groups(); track group.type) {
          <h2 class="group-title">
            <button type="button" class="group-toggle" [attr.aria-expanded]="!isCollapsed(group.type)" [attr.aria-controls]="'group-' + group.type" (click)="collapsedTypes.toggle(group.type)" [attr.data-testid]="'group-toggle-' + group.type">
              <svg class="chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
              <span>{{ 'sheet.type.' + group.type | transloco }}</span>
              <span>{{ group.sheets.length }}</span>
            </button>
          </h2>
          @if (visibleSheets(group); as sheets) {
          <ul class="plain rows" [id]="'group-' + group.type">
            @for (sheet of sheets; track sheet.id) {
              <li class="sheet-row" data-testid="sheet-row">
                <span class="avatar" aria-hidden="true">{{ initial(sheet.title) }}</span>
                <span class="row-text">
                  <a [routerLink]="['/bible/sheets', sheet.id]" routerLinkActive="active">{{ sheet.title || ('sheet.untitled' | transloco) }}</a>
                  <span class="muted small">{{ subtitle(sheet) }}</span>
                </span>
              </li>
            }
          </ul>
          }
        } @empty {
          <p class="muted" data-testid="sheet-empty">{{ 'bible.empty' | transloco }}</p>
        }
      </div>
    </section>
  `,
})
export class SheetList {
  protected readonly store = inject(BibleStore);
  protected readonly collapsedTypes = inject(CollapsedTypes);
  private readonly settings = inject(AppSettingsService);
  private readonly transloco = inject(TranslocoService);
  private readonly router = inject(Router);
  private readonly filters = inject(SheetFilters);

  /** Id of the sheet open in the editor, read from the URL. */
  private readonly currentId = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      startWith(null),
      map(() => /\/bible\/sheets\/([^/?#]+)/.exec(this.router.url)?.[1] ?? null),
    ),
    { initialValue: null },
  );

  /** `?new=1` opens the creation form (palette command). */
  readonly requestNew = input<string | undefined>(undefined, { alias: 'new' });

  protected readonly types = SHEET_TYPES;
  protected readonly creating = signal(false);
  protected readonly newType = signal<SheetType>('character');
  protected readonly newTitle = signal('');
  private readonly restored = this.filters.load();
  protected readonly selectedTypes = signal<ReadonlySet<string>>(new Set(this.restored.types.filter((t) => (SHEET_TYPES as readonly string[]).includes(t))));
  protected readonly query = signal(this.restored.query);
  protected readonly status = signal(this.restored.status);
  protected readonly tag = signal(this.restored.tag);

  protected readonly statuses = computed(() =>
    this.settings.settings().statuses.map((s) => ({ id: s.id, label: s.name ?? this.transloco.translate(`status.${s.id}`) })),
  );
  protected readonly allTags = computed(() => [...new Set(this.store.sheets().flatMap((s) => s.tags))].sort());

  protected readonly typeCounts = computed(() => {
    const counts: Record<string, number> = {};
    for (const s of this.store.sheets()) {
      counts[s.type] = (counts[s.type] ?? 0) + 1;
    }
    return counts;
  });

  /** One removable chip per active filter, whether or not the filter block is open. */
  protected readonly activeFilters = computed<ActiveFilter[]>(() => {
    const list: ActiveFilter[] = [...this.selectedTypes()].map((t) => ({ kind: 'type', value: t, label: this.transloco.translate(`sheet.type.${t}`) }));
    if (this.status() !== '') {
      list.push({ kind: 'status', value: this.status(), label: this.statuses().find((s) => s.id === this.status())?.label ?? this.status() });
    }
    if (this.tag() !== '') {
      list.push({ kind: 'tag', value: this.tag(), label: `#${this.tag()}` });
    }
    if (this.query().trim() !== '') {
      list.push({ kind: 'text', value: this.query(), label: `"${this.query().trim()}"` });
    }
    return list;
  });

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

  protected readonly anyExpanded = computed(() => {
    const collapsed = this.collapsedTypes.collapsed();
    return this.groups().some((g) => !collapsed.has(g.type));
  });

  constructor() {
    void this.store.load();
    effect(() => {
      this.filters.save({ types: [...this.selectedTypes()], status: this.status(), tag: this.tag(), query: this.query() });
    });
    // Once the store is loaded, drop a status or tag that no longer exists.
    effect(() => {
      if (!this.store.loaded()) {
        return;
      }
      untracked(() => {
        if (this.status() !== '' && !this.statuses().some((s) => s.id === this.status())) {
          this.status.set('');
        }
        if (this.tag() !== '' && !this.allTags().includes(this.tag())) {
          this.tag.set('');
        }
      });
    });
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

  /** Rows shown for a group: all of them, or only the open sheet when the group is collapsed. Null when nothing is shown. */
  protected visibleSheets(group: { type: string; sheets: SheetSummary[] }): SheetSummary[] | null {
    if (!this.isCollapsed(group.type)) {
      return group.sheets;
    }
    const current = group.sheets.filter((s) => s.id === this.currentId());
    return current.length > 0 ? current : null;
  }

  protected isCollapsed(type: string): boolean {
    return this.collapsedTypes.collapsed().has(type);
  }

  /** Collapses every visible group, or expands them when all of them are already collapsed. */
  protected toggleAll(): void {
    this.collapsedTypes.setAll(
      this.groups().map((g) => g.type),
      this.anyExpanded(),
    );
  }

  protected removeFilter(filter: ActiveFilter): void {
    switch (filter.kind) {
      case 'type':
        this.selectedTypes.update((set) => new Set([...set].filter((t) => t !== filter.value)));
        break;
      case 'status':
        this.status.set('');
        break;
      case 'tag':
        this.tag.set('');
        break;
      case 'text':
        this.query.set('');
        break;
    }
  }

  protected reset(): void {
    this.selectedTypes.set(new Set());
    this.query.set('');
    this.status.set('');
    this.tag.set('');
    this.filters.clear();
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
