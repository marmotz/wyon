import { Component, computed, effect, inject, signal } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { CommandRegistry } from '../../core/commands/command-registry';
import { Autocomplete } from '../../shared/ui/autocomplete';
import { Dialog } from '../../shared/ui/dialog';
import { PALETTE_SOURCES, PaletteService, type PaletteItem } from './palette.service';

interface Row {
  readonly id: string;
  readonly label: string;
  readonly group: string;
  readonly shortcut: string | undefined;
  readonly run: () => void | Promise<void>;
}

export const fold = (text: string): string =>
  text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Keyboard-first entry point (D59): a few letters to reach a space, a sheet, or an action. */
@Component({
  selector: 'wyon-command-palette',
  imports: [Autocomplete, Dialog, TranslocoPipe],
  template: `
    @if (palette.isOpen()) {
      <wyon-dialog [label]="'palette.title' | transloco" testId="palette-overlay" (closed)="palette.close()">
        <wyon-autocomplete
          large
          [items]="rows()"
          [label]="'palette.placeholder' | transloco"
          [query]="query()"
          (queryChange)="onQuery($event)"
          (chosen)="choose($event)"
          [emptyText]="'palette.empty' | transloco"
          testId="palette-input"
          optionTestId="palette-row"
          emptyTestId="palette-empty"
        >
          <ng-template let-row>
            <span class="grow">{{ row.label }}</span>
            @if (row.group) {
              <span class="muted small">{{ row.group }}</span>
            }
            @if (row.shortcut) {
              <kbd>{{ row.shortcut }}</kbd>
            }
          </ng-template>
        </wyon-autocomplete>
      </wyon-dialog>
    }
  `,
})
export class CommandPalette {
  protected readonly palette = inject(PaletteService);
  private readonly registry = inject(CommandRegistry);
  private readonly transloco = inject(TranslocoService);
  private readonly sources = inject(PALETTE_SOURCES, { optional: true }) ?? [];

  protected readonly query = signal('');
  private readonly extra = signal<readonly PaletteItem[]>([]);
  private searchToken = 0;

  private readonly commandRows = computed<Row[]>(() => {
    // Re-evaluated whenever the registry or the shortcuts change; labels are translated at read time.
    this.registry.shortcutOverrides();
    const needle = fold(this.query()).split(/\s+/).filter(Boolean);
    return this.registry
      .available()
      .map((c) => {
        const label = this.transloco.translate(c.labelKey);
        const group = c.groupKey ? this.transloco.translate(c.groupKey) : '';
        const haystack = fold([label, group, ...(c.keywords ?? [])].join(' '));
        return { c, label, group, haystack };
      })
      .filter(({ haystack }) => needle.every((n) => haystack.includes(n)))
      .map(({ c, label, group }) => ({ id: `cmd:${c.id}`, label, group, shortcut: this.registry.shortcutOf(c.id), run: c.run }));
  });

  protected readonly rows = computed<Row[]>(() => [
    ...this.commandRows(),
    ...this.extra().map((i) => ({ id: i.id, label: i.label, group: i.hint ?? '', shortcut: undefined, run: i.run })),
  ]);

  constructor() {
    effect(() => {
      if (this.palette.isOpen()) {
        this.query.set('');
        void this.search('');
      }
    });
  }

  private async search(query: string): Promise<void> {
    const token = ++this.searchToken;
    const lists = await Promise.all(this.sources.map(async (s) => s.search(query)));
    if (token === this.searchToken) {
      this.extra.set(query.trim() === '' ? [] : lists.flat());
    }
  }

  protected onQuery(value: string): void {
    this.query.set(value);
    void this.search(value);
  }

  protected choose(row: Row): void {
    this.palette.close();
    void row.run();
  }
}
