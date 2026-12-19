import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { FOOTNOTE_PLACEMENTS, type FootnotePlacement, type PlanViewNode } from '@wyon/core';
import { Select, type SelectOption } from '../shared/ui/select';
import { checkState, type CheckState } from './export-selection';
import { EXPORT_FORMATS, ExportStore, PAGE_MARGINS, PAGE_SIZES } from './export-store';
import { Button } from '../shared/ui/button';
import { Field } from '../shared/ui/field';
import { Checkbox } from '../shared/ui/checkbox';
import { Chip } from '../shared/ui/chip';
import { Callout } from '../shared/ui/callout';
import { List } from '../shared/ui/list';
import { PageHeader } from '../shared/ui/page-header';
import { Empty } from '../shared/ui/empty';

interface Row {
  readonly node: PlanViewNode;
  readonly depth: number;
  readonly state: CheckState;
}

/**
 * Export (export.md, word-exchange.md): the work "as if finished" in docx, Markdown, plain text, ePub or PDF; the
 * whole work or a selection of sections and texts; where the notes go; for Word, the people the file is for, whose
 * earlier feedback and the author's replies travel with it; for PDF, the page.
 */
@Component({
  selector: 'wyon-export',
  imports: [Empty, PageHeader, List, Callout, Chip, Button, TranslocoPipe, RouterLink, Select, Field, Checkbox],
  template: `
    <section class="page export" data-testid="export">
      <wyon-page-header [heading]="'nav.export' | transloco" [hint]="'export.hint' | transloco" />

      <h2>{{ 'export.format' | transloco }}</h2>
      <div class="row wrap" role="radiogroup" [attr.aria-label]="'export.format' | transloco">
        @for (f of formats; track f) {
          <button type="button" role="radio" wyon-button [attr.aria-checked]="store.format() === f" [attr.aria-pressed]="store.format() === f" (click)="store.format.set(f)" [attr.data-testid]="'format-' + f">
            {{ 'export.format.' + f | transloco }}
          </button>
        }
      </div>

      <h2>{{ 'export.selection' | transloco }}</h2>
      <div class="row wrap">
        <button type="button" wyon-button variant="ghost" (click)="store.selectAll(true)" data-testid="select-all">{{ 'export.select-all' | transloco }}</button>
        <button type="button" wyon-button variant="ghost" (click)="store.selectAll(false)" data-testid="select-none">{{ 'export.select-none' | transloco }}</button>
        <span class="muted small" data-testid="selection-count">{{ 'export.selection-count' | transloco: { checked: store.checkedCount(), total: store.textCount() } }}</span>
      </div>
      <ul wyon-list data-testid="selection-tree">
        @for (row of rows(); track row.node.id) {
          <li class="tree-row" [style.padding-inline-start.rem]="0.5 + row.depth * 1.25" data-testid="selection-row" [attr.data-id]="row.node.id">
            <wyon-checkbox row [checked]="row.state === 'all'" [indeterminate]="row.state === 'some'" (checkedChange)="store.toggleNode(row.node, row.state !== 'all')" testId="selection-check"><span [class.section]="row.node.kind === 'section'">{{ row.node.title || row.node.id }}</span></wyon-checkbox>
          </li>
        } @empty {
          <li wyon-empty data-testid="selection-empty">{{ 'export.no-texts' | transloco }}</li>
        }
      </ul>

      @if (unplaced().length) {
        <div wyon-callout variant="warn" data-testid="export-unplaced">
          <div>
            <strong>{{ 'export.unplaced' | transloco: { count: unplaced().length } }}</strong>
            <ul>
              @for (text of unplaced(); track text.id) {
                <li>{{ text.title || ('structure.untitled' | transloco) }}</li>
              }
            </ul>
            <a wyon-button size="sm" routerLink="/structure" data-testid="to-structure">{{ 'export.unplaced-action' | transloco }}</a>
          </div>
        </div>
      }

      <h2>{{ 'export.notes' | transloco }}</h2>
      <div wyon-field>
        <wyon-select [label]="'export.notes' | transloco" [options]="noteOptions()" [emptyLabel]="notesDefaultLabel()" [value]="store.notes()" [block]="true" (picked)="setNotes($event)" testId="notes" />
      </div>

      @if (store.format() === 'docx') {
        <h2>{{ 'export.recipients' | transloco }}</h2>
        <p class="muted small">{{ 'export.recipients-hint' | transloco }}</p>
        <ul wyon-list class="row wrap" data-testid="recipients">
          @for (name of store.knownPeople(); track name) {
            <li>
              <wyon-checkbox row chip [checked]="store.targets().includes(name)" (checkedChange)="store.toggleTarget(name)" testId="recipient" [name]="name">{{ name }}</wyon-checkbox>
            </li>
          }
        </ul>
        <div class="row">
          <input type="text" #other [placeholder]="'export.recipient-add' | transloco" (keydown.enter)="addRecipient(other)" data-testid="recipient-input" />
          <button type="button" wyon-button (click)="addRecipient(other)" data-testid="recipient-add">{{ 'export.add' | transloco }}</button>
        </div>
        <ul wyon-list class="row wrap" data-testid="recipients-chosen">
          @for (name of extraTargets(); track name) {
            <li wyon-chip removable glyph="x" [removeLabel]="'sheet.link-remove' | transloco" (removed)="store.toggleTarget(name)">{{ name }}</li>
          }
        </ul>
      }

      @if (store.format() === 'pdf') {
        <h2>{{ 'export.pdf' | transloco }}</h2>
        <div class="grid2">
          <div wyon-field [label]="'export.page-size' | transloco">
            <wyon-select [label]="'export.page-size' | transloco" [options]="sizeOptions" [emptyLabel]="'export.page-default' | transloco" [value]="store.pageSize()" [block]="true" (picked)="store.pageSize.set($event)" testId="page-size" />
          </div>
          <div wyon-field [label]="'export.page-margin' | transloco">
            <wyon-select [label]="'export.page-margin' | transloco" [options]="marginOptions" [emptyLabel]="'export.page-default' | transloco" [value]="store.pageMargin()" [block]="true" (picked)="store.pageMargin.set($event)" testId="page-margin" />
          </div>
        </div>
      }

      <div class="row wrap action">
        <button type="button" wyon-button variant="primary" [disabled]="!store.canExport()" (click)="store.run()" data-testid="export-run">{{ 'export.run' | transloco }}</button>
        <a wyon-button routerLink="/typography" data-testid="to-typography">{{ 'nav.typography' | transloco }}</a>
        <a wyon-button routerLink="/feedback" data-testid="to-feedback">{{ 'nav.feedback' | transloco }}</a>
      </div>

      @if (store.result(); as r) {
        <p wyon-callout role="status" data-testid="export-done">{{ 'export.done' | transloco: { path: r.path, bytes: r.bytes, texts: r.texts } }}</p>
        @if (r.format === 'docx') {
          <p class="muted small" data-testid="export-word-hint">{{ 'export.word-hint' | transloco }}</p>
        }
      }
      @if (store.cancelled()) {
        <p class="muted" role="status" data-testid="export-cancelled">{{ 'export.cancelled' | transloco }}</p>
      }
    </section>
  `,
  styles: `
    .section { font-weight: 700; }
    .action { margin-top: 1.25rem; }
  `,
})
export class Export {
  protected readonly store = inject(ExportStore);

  protected readonly formats = EXPORT_FORMATS;
  protected readonly sizeOptions: readonly SelectOption[] = PAGE_SIZES.map((id) => ({ id, label: id }));
  protected readonly marginOptions: readonly SelectOption[] = PAGE_MARGINS.map((id) => ({ id, label: id }));

  private readonly transloco = inject(TranslocoService);
  private readonly lang = toSignal(this.transloco.langChanges$);
  protected readonly noteOptions = computed<SelectOption[]>(() => {
    this.lang();
    return FOOTNOTE_PLACEMENTS.map((id) => ({ id, label: this.transloco.translate(`settings.footnotes.${id}`) }));
  });
  /** "Default (<the placement set in the project settings>)": the choice that follows the project. */
  protected readonly notesDefaultLabel = computed(() => {
    this.lang();
    return this.transloco.translate('export.notes-default', { setting: this.transloco.translate(`settings.footnotes.${this.settingLabel()}`) });
  });

  protected readonly rows = computed<readonly Row[]>(() => {
    const checked = this.store.checked();
    const out: Row[] = [];
    const walk = (nodes: readonly PlanViewNode[], depth: number): void => {
      for (const node of nodes) {
        out.push({ node, depth, state: checkState(checked, node) });
        if (node.kind === 'section') {
          walk(node.children, depth + 1);
        }
      }
    };
    walk(this.store.plan()?.items ?? [], 0);
    return out;
  });

  /** Texts outside the plan are never exported: say which, so that none is left out unnoticed. */
  protected readonly unplaced = computed(() => this.store.plan()?.unplaced ?? []);

  /** Recipients typed by hand: those not already offered as a known person. */
  protected readonly extraTargets = computed(() => this.store.targets().filter((t) => !this.store.knownPeople().includes(t)));

  protected setNotes(placement: string): void {
    this.store.notes.set(placement as FootnotePlacement | '');
  }

  protected settingLabel(): string {
    return this.store.settings()?.footnotes ?? 'page';
  }

  protected addRecipient(input: HTMLInputElement): void {
    this.store.addTarget(input.value);
    input.value = '';
  }
}
