import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { FOOTNOTE_PLACEMENTS, type FootnotePlacement, type PlanViewNode } from '@wyon/core';
import { checkState, type CheckState } from './export-selection';
import { EXPORT_FORMATS, ExportStore, PAGE_MARGINS, PAGE_SIZES } from './export-store';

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
  imports: [TranslocoPipe, RouterLink],
  template: `
    <section class="page export" data-testid="export">
      <h1>{{ 'nav.export' | transloco }}</h1>
      <p class="muted small">{{ 'export.hint' | transloco }}</p>

      <h2>{{ 'export.format' | transloco }}</h2>
      <div class="row wrap" role="radiogroup" [attr.aria-label]="'export.format' | transloco">
        @for (f of formats; track f) {
          <button type="button" role="radio" class="btn" [attr.aria-checked]="store.format() === f" [attr.aria-pressed]="store.format() === f" (click)="store.format.set(f)" [attr.data-testid]="'format-' + f">
            {{ 'export.format.' + f | transloco }}
          </button>
        }
      </div>

      <h2>{{ 'export.selection' | transloco }}</h2>
      <div class="row wrap">
        <button type="button" class="btn ghost" (click)="store.selectAll(true)" data-testid="select-all">{{ 'export.select-all' | transloco }}</button>
        <button type="button" class="btn ghost" (click)="store.selectAll(false)" data-testid="select-none">{{ 'export.select-none' | transloco }}</button>
        <span class="muted small" data-testid="selection-count">{{ 'export.selection-count' | transloco: { checked: store.checkedCount(), total: store.textCount() } }}</span>
      </div>
      <ul class="plain" data-testid="selection-tree">
        @for (row of rows(); track row.node.id) {
          <li class="tree-row" [style.padding-inline-start.rem]="0.5 + row.depth * 1.25" data-testid="selection-row" [attr.data-id]="row.node.id">
            <label class="row">
              <input type="checkbox" [checked]="row.state === 'all'" [indeterminate]="row.state === 'some'" (change)="store.toggleNode(row.node, row.state !== 'all')" data-testid="selection-check" />
              <span [class.section]="row.node.kind === 'section'">{{ row.node.title || row.node.id }}</span>
            </label>
          </li>
        } @empty {
          <li class="muted" data-testid="selection-empty">{{ 'export.no-texts' | transloco }}</li>
        }
      </ul>

      <h2>{{ 'export.notes' | transloco }}</h2>
      <label class="field">
        <select (change)="setNotes($event)" data-testid="notes">
          <option value="" [selected]="store.notes() === ''">{{ 'export.notes-default' | transloco: { setting: ('settings.footnotes.' + settingLabel() | transloco) } }}</option>
          @for (p of placements; track p) {
            <option [value]="p" [selected]="store.notes() === p">{{ 'settings.footnotes.' + p | transloco }}</option>
          }
        </select>
      </label>

      @if (store.format() === 'docx') {
        <h2>{{ 'export.recipients' | transloco }}</h2>
        <p class="muted small">{{ 'export.recipients-hint' | transloco }}</p>
        <ul class="plain row wrap" data-testid="recipients">
          @for (name of store.knownPeople(); track name) {
            <li>
              <label class="row chip">
                <input type="checkbox" [checked]="store.targets().includes(name)" (change)="store.toggleTarget(name)" data-testid="recipient" [attr.data-name]="name" />
                {{ name }}
              </label>
            </li>
          }
        </ul>
        <div class="row">
          <input type="text" #other [placeholder]="'export.recipient-add' | transloco" (keydown.enter)="addRecipient(other)" data-testid="recipient-input" />
          <button type="button" class="btn" (click)="addRecipient(other)" data-testid="recipient-add">{{ 'export.add' | transloco }}</button>
        </div>
        <ul class="plain row wrap" data-testid="recipients-chosen">
          @for (name of extraTargets(); track name) {
            <li class="chip">{{ name }} <button type="button" class="btn link" (click)="store.toggleTarget(name)" [attr.aria-label]="'sheet.link-remove' | transloco">x</button></li>
          }
        </ul>
      }

      @if (store.format() === 'pdf') {
        <h2>{{ 'export.pdf' | transloco }}</h2>
        <div class="grid2">
          <label class="field">
            <span>{{ 'export.page-size' | transloco }}</span>
            <select (change)="store.pageSize.set(value($event))" data-testid="page-size">
              <option value="" [selected]="store.pageSize() === ''">{{ 'export.page-default' | transloco }}</option>
              @for (s of sizes; track s) {
                <option [value]="s" [selected]="store.pageSize() === s">{{ s }}</option>
              }
            </select>
          </label>
          <label class="field">
            <span>{{ 'export.page-margin' | transloco }}</span>
            <select (change)="store.pageMargin.set(value($event))" data-testid="page-margin">
              <option value="" [selected]="store.pageMargin() === ''">{{ 'export.page-default' | transloco }}</option>
              @for (m of margins; track m) {
                <option [value]="m" [selected]="store.pageMargin() === m">{{ m }}</option>
              }
            </select>
          </label>
        </div>
      }

      <div class="row wrap action">
        <button type="button" class="btn primary" [disabled]="!store.canExport()" (click)="store.run()" data-testid="export-run">{{ 'export.run' | transloco }}</button>
        <a class="btn" routerLink="/typography" data-testid="to-typography">{{ 'nav.typography' | transloco }}</a>
        <a class="btn" routerLink="/feedback" data-testid="to-feedback">{{ 'nav.feedback' | transloco }}</a>
      </div>

      @if (store.result(); as r) {
        <p class="banner" role="status" data-testid="export-done">{{ 'export.done' | transloco: { path: r.path, bytes: r.bytes, texts: r.texts } }}</p>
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
  protected readonly placements = FOOTNOTE_PLACEMENTS;
  protected readonly sizes = PAGE_SIZES;
  protected readonly margins = PAGE_MARGINS;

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

  /** Recipients typed by hand: those not already offered as a known person. */
  protected readonly extraTargets = computed(() => this.store.targets().filter((t) => !this.store.knownPeople().includes(t)));

  protected value(event: Event): string {
    return (event.target as HTMLSelectElement).value;
  }

  protected setNotes(event: Event): void {
    this.store.notes.set(this.value(event) as FootnotePlacement | '');
  }

  protected settingLabel(): string {
    return this.store.settings()?.footnotes ?? 'page';
  }

  protected addRecipient(input: HTMLInputElement): void {
    this.store.addTarget(input.value);
    input.value = '';
  }
}
