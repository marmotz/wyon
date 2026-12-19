import { Component, computed, effect, inject, signal } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { CommandRegistry } from '../../core/commands/command-registry';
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
  imports: [Dialog, TranslocoPipe],
  template: `
    @if (palette.isOpen()) {
      <wyon-dialog [label]="'palette.title' | transloco" testId="palette-overlay" (closed)="palette.close()">
          <input
            data-autofocus
            type="text"
            class="palette-input"
            role="combobox"
            aria-expanded="true"
            aria-controls="palette-results"
            [attr.aria-activedescendant]="rows().length ? 'palette-row-' + active() : null"
            [attr.aria-label]="'palette.placeholder' | transloco"
            [placeholder]="'palette.placeholder' | transloco"
            [value]="query()"
            (input)="onInput($event)"
            (keydown)="onKey($event)"
            data-testid="palette-input"
          />
          <ul id="palette-results" role="listbox" class="palette-results">
            @for (row of rows(); track row.id; let i = $index) {
              <li
                role="option"
                [id]="'palette-row-' + i"
                [class.active]="i === active()"
                [attr.aria-selected]="i === active()"
                (click)="choose(row)"
                data-testid="palette-row"
              >
                <span class="grow">{{ row.label }}</span>
                @if (row.group) {
                  <span class="muted small">{{ row.group }}</span>
                }
                @if (row.shortcut) {
                  <kbd>{{ row.shortcut }}</kbd>
                }
              </li>
            } @empty {
              <li class="muted" data-testid="palette-empty">{{ 'palette.empty' | transloco }}</li>
            }
          </ul>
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
  protected readonly active = signal(0);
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
        this.active.set(0);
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

  protected onInput(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.query.set(value);
    this.active.set(0);
    void this.search(value);
  }

  protected onKey(event: KeyboardEvent): void {
    const count = this.rows().length;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      this.active.update((i) => (count === 0 ? 0 : (i + 1) % count));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      this.active.update((i) => (count === 0 ? 0 : (i - 1 + count) % count));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const row = this.rows()[this.active()];
      if (row) {
        this.choose(row);
      }
    }
  }

  protected choose(row: Row): void {
    this.palette.close();
    void row.run();
  }
}
