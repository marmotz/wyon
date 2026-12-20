import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { filter, map, startWith } from 'rxjs';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { SHEET_TYPES, type SheetSummary, type SheetType } from '@wyon/core';
import { StatusStore } from '../core/project/status-store';
import { BibleStore } from './bible-store';
import { CollapsedTypes } from './collapsed-types';
import { SheetIdentity } from './sheet-identity';
import { SheetFilters } from './sheet-filters';
import { MultiSelect, type MultiSelectOption } from '../shared/ui/multi-select';
import { TypeSelect } from '../shared/ui/type-select';
import { SHEET_TYPE_ICONS } from './sheet-type-icons';
import { fold } from '../shared/ui/match-segments';
import { Button } from '../shared/ui/button';
import { Chip } from '../shared/ui/chip';
import { List } from '../shared/ui/list';
import { Icon } from '../shared/ui/icon';
import { PageHeader } from '../shared/ui/page-header';
import { ToggleAll } from '../shared/ui/toggle-all';
import { Empty } from '../shared/ui/empty';
import { revealCurrent } from '../shared/ui/reveal-current';

interface ActiveFilter {
  kind: 'type' | 'status' | 'tag' | 'text';
  value: string;
  label: string;
  /** SVG path drawn before the label. */
  icon: string;
}

const STATUS_ICON = 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 12.5l3 3 5-6';
const TAG_ICON = 'M9 4L7 20M17 4l-2 16M4 9h16M3 15h16';
const TEXT_ICON = 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4';

/** Bible: every sheet, filtered by type, text, status and tag. Opening a row goes to its editor. */
@Component({
  selector: 'wyon-sheet-list',
  imports: [Empty, ToggleAll, PageHeader, Icon, List, Chip, Button, RouterLink, RouterLinkActive, TranslocoPipe, MultiSelect, SheetIdentity, TypeSelect],
  template: `
    <section class="sheet-list" data-testid="sheet-list">
      <wyon-page-header [heading]="'nav.bible' | transloco" compact>
        <button type="button" wyon-button variant="primary" size="sm" (click)="creating.set(!creating())" data-testid="new-sheet">+ {{ 'cmd.sheet.new' | transloco }}</button>
      </wyon-page-header>

      @if (creating()) {
        <form class="create-form" (submit)="create($event)" data-testid="create-form">
          <wyon-type-select [types]="types" [label]="'sheet.type-label' | transloco" testId="create-type" [(value)]="newType" />
          <input type="text" [attr.aria-label]="'sheet.title' | transloco" [placeholder]="'sheet.title' | transloco" [value]="newTitle()" (input)="newTitle.set(text($event))" data-testid="create-title" />
          <button type="submit" wyon-button variant="primary" data-testid="create-submit">{{ 'sheet.create' | transloco }}</button>
        </form>
      }

      <div class="filter-panel" role="search" data-testid="filter-panel">
        <input type="search" class="list-search" [attr.aria-label]="'bible.search' | transloco" [placeholder]="'bible.search-placeholder' | transloco" [value]="query()" (input)="query.set(text($event))" data-testid="filter-text" />

        <details class="list-filters">
          <summary>{{ 'bible.filters' | transloco }}</summary>
          <div class="filter-grid" role="group" [attr.aria-label]="'bible.filters' | transloco">
            <span class="muted small">{{ 'bible.types' | transloco }}</span>
            <wyon-multi-select testId="filter-types" [options]="typeOptions()" [label]="'bible.types' | transloco" [summary]="'bible.types-selected' | transloco: { count: selectedTypes().size }" [(value)]="selectedTypes" />
            <span class="muted small">{{ 'sheet.status' | transloco }}</span>
            <wyon-multi-select testId="filter-status" [options]="statusOptions()" [label]="'sheet.status' | transloco" [summary]="'bible.statuses-selected' | transloco: { count: selectedStatuses().size }" [(value)]="selectedStatuses" />
            <span class="muted small">{{ 'sheet.tags' | transloco }}</span>
            <wyon-multi-select testId="filter-tags" [searchLabel]="'bible.search-placeholder' | transloco" [emptyText]="'palette.empty' | transloco" [options]="tagOptions()" [label]="'sheet.tags' | transloco" [summary]="'bible.tags-selected' | transloco: { count: selectedTags().size }" [(value)]="selectedTags" />
          </div>
        </details>

        <div class="filter-chips" data-testid="filter-chips">
          @for (f of activeFilters(); track f.kind + f.value) {
            <button type="button" wyon-chip removable [kind]="f.kind" [attr.aria-label]="'bible.remove-filter' | transloco: { label: f.label }" (click)="removeFilter(f)" [attr.data-testid]="'filter-chip-' + f.kind">
              <svg wyon-icon class="nav-icon" [d]="f.icon"></svg>
              <span>{{ f.label }}</span>
            </button>
          }
          @if (activeFilters().length > 0) {
            <button type="button" wyon-button variant="ghost" size="sm" (click)="reset()" data-testid="filter-reset">{{ 'bible.reset' | transloco }}</button>
          }
        </div>
      </div>

      @if (filtered().length > 0 || groups().length > 0) {
        <div class="list-summary">
          @if (filtered().length > 0) {
            <p class="muted small list-count" data-testid="sheet-count">{{ 'bible.count' | transloco: { count: filtered().length } }}</p>
          }
          @if (groups().length > 0) {
            <wyon-toggle-all [expanded]="anyExpanded()" (toggled)="toggleAll()" testId="toggle-all-groups" />
          }
        </div>
      }

      <div class="list-scroll" data-testid="sheet-rows">
        @for (group of groups(); track group.type) {
          <h2 class="group-title">
            <button type="button" wyon-button variant="ghost" class="group-toggle" [attr.aria-expanded]="!isCollapsed(group.type)" [attr.aria-controls]="'group-' + group.type" (click)="collapsedTypes.toggle(group.type)" [attr.data-testid]="'group-toggle-' + group.type">
              <svg wyon-icon class="chevron" name="chevron-down"></svg>
              <svg wyon-icon class="type-icon" [d]="typeIcons[group.type]"></svg>
              <span class="type-name">{{ 'sheet.type.' + group.type | transloco }}</span>
              <span>{{ group.sheets.length }}</span>
            </button>
          </h2>
          @if (visibleSheets(group); as sheets) {
          <ul wyon-list class="rows" [id]="'group-' + group.type">
            @for (sheet of sheets; track sheet.id) {
              <li class="sheet-row" [attr.data-sheet-id]="sheet.id" data-testid="sheet-row">
                <a [routerLink]="['/bible/sheets', sheet.id]" routerLinkActive="active"><wyon-sheet-identity [sheet]="sheet" /></a>
              </li>
            }
          </ul>
          }
        } @empty {
          <p wyon-empty data-testid="sheet-empty">{{ 'bible.empty' | transloco }}</p>
        }
      </div>
    </section>
  `,
})
export class SheetList {
  protected readonly store = inject(BibleStore);
  protected readonly collapsedTypes = inject(CollapsedTypes);
  protected readonly statusStore = inject(StatusStore);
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
  protected readonly typeIcons = SHEET_TYPE_ICONS;
  protected readonly creating = signal(false);
  protected readonly newType = signal<SheetType>('character');
  protected readonly newTitle = signal('');
  private readonly restored = this.filters.load();
  protected readonly selectedTypes = signal<ReadonlySet<string>>(new Set(this.restored.types.filter((t) => (SHEET_TYPES as readonly string[]).includes(t))));
  protected readonly query = signal(this.restored.query);
  protected readonly selectedStatuses = signal<ReadonlySet<string>>(new Set(this.restored.statuses));
  protected readonly selectedTags = signal<ReadonlySet<string>>(new Set(this.restored.tags));

  protected readonly statuses = this.statusStore.options;
  protected readonly allTags = computed(() => [...new Set(this.store.sheets().flatMap((s) => s.tags))].sort());

  protected readonly typeOptions = computed<MultiSelectOption[]>(() => {
    const counts = this.countBy((s) => [s.type]);
    return this.types.map((type) => ({ id: type, label: this.transloco.translate(`sheet.type.${type}`), icon: SHEET_TYPE_ICONS[type], count: counts[type] ?? 0 }));
  });

  protected readonly statusOptions = computed<MultiSelectOption[]>(() => {
    const counts = this.countBy((s) => (s.status ? [s.status] : []));
    return this.statuses().map((s) => ({ id: s.id, label: s.label ?? s.id, count: counts[s.id] ?? 0 }));
  });

  protected readonly tagOptions = computed<MultiSelectOption[]>(() => {
    const counts = this.countBy((s) => s.tags);
    return this.allTags().map((t) => ({ id: t, label: `#${t}`, count: counts[t] ?? 0 }));
  });

  /** One removable chip per active filter, whether or not the filter block is open. */
  protected readonly activeFilters = computed<ActiveFilter[]>(() => {
    const list: ActiveFilter[] = [...this.selectedTypes()].map((t) => ({ kind: 'type', value: t, label: this.transloco.translate(`sheet.type.${t}`), icon: SHEET_TYPE_ICONS[t as SheetType] }));
    for (const id of this.selectedStatuses()) {
      list.push({ kind: 'status', value: id, label: this.statuses().find((s) => s.id === id)?.label ?? id, icon: STATUS_ICON });
    }
    for (const t of this.selectedTags()) {
      list.push({ kind: 'tag', value: t, label: `#${t}`, icon: TAG_ICON });
    }
    if (this.query().trim() !== '') {
      list.push({ kind: 'text', value: this.query(), label: `"${this.query().trim()}"`, icon: TEXT_ICON });
    }
    return list;
  });

  protected readonly filtered = computed(() => {
    const types = this.selectedTypes();
    const statuses = this.selectedStatuses();
    const tags = this.selectedTags();
    const needle = fold(this.query()).trim();
    return this.store
      .sheets()
      .filter(
        (s) =>
          (types.size === 0 || types.has(s.type)) &&
          (needle === '' || fold(s.title).includes(needle) || s.tags.some((t) => fold(t).includes(needle))) &&
          (statuses.size === 0 || (s.status !== undefined && statuses.has(s.status))) &&
          (tags.size === 0 || s.tags.some((t) => tags.has(t))),
      )
      .sort((a, b) => a.title.localeCompare(b.title));
  });

  /**
   * The filtered sheets under their type, in the order of the types; a type with no sheet is left out. The open sheet
   * is listed even when the filters leave it out.
   */
  protected readonly groups = computed(() => {
    const matches = this.filtered();
    const id = this.currentId();
    const hidden = matches.some((s) => s.id === id) ? undefined : this.store.sheets().find((s) => s.id === id);
    const sheets = hidden ? [...matches, hidden].sort((a, b) => a.title.localeCompare(b.title)) : matches;
    return this.types.map((type) => ({ type, sheets: sheets.filter((s) => s.type === type) })).filter((g) => g.sheets.length > 0);
  });

  protected readonly anyExpanded = computed(() => {
    const collapsed = this.collapsedTypes.collapsed();
    return this.groups().some((g) => !collapsed.has(g.type));
  });

  constructor() {
    void this.store.load();
    revealCurrent(this.currentId, this.groups, (id) => `[data-sheet-id="${id}"]`);
    effect(() => {
      this.filters.save({ types: [...this.selectedTypes()], statuses: [...this.selectedStatuses()], tags: [...this.selectedTags()], query: this.query() });
    });
    // Once the store is loaded, drop a status or tag that no longer exists.
    effect(() => {
      if (!this.store.loaded()) {
        return;
      }
      untracked(() => {
        const statusIds = this.statuses().map((s) => s.id);
        if ([...this.selectedStatuses()].some((id) => !statusIds.includes(id))) {
          this.selectedStatuses.update((set) => new Set([...set].filter((id) => statusIds.includes(id))));
        }
        const tags = this.allTags();
        if ([...this.selectedTags()].some((t) => !tags.includes(t))) {
          this.selectedTags.update((set) => new Set([...set].filter((t) => tags.includes(t))));
        }
      });
    });
    queueMicrotask(() => {
      if (this.requestNew() === '1') {
        this.creating.set(true);
      }
    });
  }

  private countBy(keys: (sheet: SheetSummary) => readonly string[]): Record<string, number> {
    const counts: Record<string, number> = {};
    for (const s of this.store.sheets()) {
      for (const key of keys(s)) {
        counts[key] = (counts[key] ?? 0) + 1;
      }
    }
    return counts;
  }

  protected text(event: Event): string {
    return (event.target as HTMLInputElement | HTMLSelectElement).value;
  }

  protected typeOf(event: Event): SheetType {
    return this.text(event) as SheetType;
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
        this.selectedStatuses.update((set) => new Set([...set].filter((id) => id !== filter.value)));
        break;
      case 'tag':
        this.selectedTags.update((set) => new Set([...set].filter((t) => t !== filter.value)));
        break;
      case 'text':
        this.query.set('');
        break;
    }
  }

  protected reset(): void {
    this.selectedTypes.set(new Set());
    this.query.set('');
    this.selectedStatuses.set(new Set());
    this.selectedTags.set(new Set());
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
