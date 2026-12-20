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
import { Card } from '../shared/ui/card';
import { DeleteButton } from '../shared/ui/delete-button';
import { Icon } from '../shared/ui/icon';
import { LocalDatePipe } from '../shared/ui/date-pipe';

interface Row {
  readonly node: PlanViewNode;
  readonly depth: number;
  readonly state: CheckState;
}

/**
 * Export (export.md, word-exchange.md): the work "as if finished" in docx, Markdown, plain text, ePub or PDF; the
 * whole work or a selection of sections and texts; where the notes go; for Word, the people the file is for, whose
 * earlier feedback and the author's replies travel with it; for PDF, the page.
 * The Word exports kept for the feedback import are listed at the bottom.
 */
@Component({
  selector: 'wyon-export',
  imports: [Empty, PageHeader, List, Callout, Card, Chip, Button, DeleteButton, Icon, TranslocoPipe, LocalDatePipe, RouterLink, Select, Field, Checkbox],
  template: `
    <section class="page export" data-testid="export">
      <wyon-page-header [heading]="'nav.export' | transloco" [hint]="'export.hint' | transloco" />

      <h2>{{ 'export.format' | transloco }}</h2>
      <div class="formats" role="radiogroup" [attr.aria-label]="'export.format' | transloco">
        @for (f of formats; track f) {
          <button type="button" role="radio" wyon-card variant="interactive" class="format" [attr.aria-checked]="store.format() === f" (click)="store.format.set(f)" [attr.data-testid]="'format-' + f">
            <svg wyon-icon name="document"></svg>
            <span class="format-text">
              <strong>{{ 'export.format.' + f | transloco }}</strong>
              <span class="muted small">{{ 'export.format-hint.' + f | transloco }}</span>
            </span>
          </button>
        }
      </div>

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

      <div class="layout">
        <div>
          <h2>{{ 'export.content' | transloco }}</h2>
          <div wyon-card variant="plain">
            <div class="row wrap tree-head">
              <span class="grow muted small" data-testid="selection-count">{{ 'export.selection-count' | transloco: { checked: store.checkedCount(), total: store.textCount() } }}</span>
              <button type="button" wyon-button variant="ghost" size="sm" (click)="store.selectAll(true)" data-testid="select-all">{{ 'export.select-all' | transloco }}</button>
              <button type="button" wyon-button variant="ghost" size="sm" (click)="store.selectAll(false)" data-testid="select-none">{{ 'export.select-none' | transloco }}</button>
            </div>
            <ul wyon-list variant="tree" data-testid="selection-tree">
              @for (row of rows(); track row.node.id) {
                <li class="tree-row" [class.section]="row.node.kind === 'section'" [style.padding-inline-start.rem]="0.75 + row.depth * 1.4" data-testid="selection-row" [attr.data-id]="row.node.id">
                  <wyon-checkbox row [checked]="row.state === 'all'" [indeterminate]="row.state === 'some'" (checkedChange)="store.toggleNode(row.node, row.state !== 'all')" testId="selection-check"><svg wyon-icon class="node-icon" [name]="row.node.kind === 'section' ? 'folder' : 'document'"></svg><span class="title">{{ row.node.title || ('structure.untitled' | transloco) }}</span></wyon-checkbox>
                </li>
              } @empty {
                <li wyon-empty data-testid="selection-empty">{{ 'export.no-texts' | transloco }}</li>
              }
            </ul>
          </div>
        </div>

        <div>
          <h2>{{ 'export.options' | transloco }}</h2>
          <div wyon-card class="options">
            <div wyon-field [label]="'export.notes' | transloco">
              <wyon-select [label]="'export.notes' | transloco" [options]="noteOptions()" [emptyLabel]="notesDefaultLabel()" [value]="store.notes()" [block]="true" (picked)="setNotes($event)" testId="notes" />
            </div>

            @if (store.format() === 'docx') {
              <div wyon-field [label]="'export.recipients' | transloco" [hint]="'export.recipients-hint' | transloco">
                @if (store.knownPeople().length) {
                  <ul wyon-list class="row wrap" data-testid="recipients">
                    @for (name of store.knownPeople(); track name) {
                      <li>
                        <wyon-checkbox row chip [checked]="store.targets().includes(name)" (checkedChange)="store.toggleTarget(name)" testId="recipient" [name]="name">{{ name }}</wyon-checkbox>
                      </li>
                    }
                  </ul>
                } @else {
                  <ul wyon-list data-testid="recipients"></ul>
                }
                <div class="row add">
                  <input type="text" class="grow" #other [attr.aria-label]="'export.recipient-add' | transloco" [placeholder]="'export.recipient-add' | transloco" (keydown.enter)="addRecipient(other)" data-testid="recipient-input" />
                  <button type="button" wyon-button (click)="addRecipient(other)" data-testid="recipient-add">{{ 'export.add' | transloco }}</button>
                </div>
                <ul wyon-list class="row wrap" data-testid="recipients-chosen">
                  @for (name of extraTargets(); track name) {
                    <li wyon-chip removable glyph="x" [removeLabel]="'sheet.link-remove' | transloco" (removed)="store.toggleTarget(name)">{{ name }}</li>
                  }
                </ul>
              </div>
            }

            @if (store.format() === 'pdf') {
              <div wyon-field [label]="'export.page-size' | transloco">
                <wyon-select [label]="'export.page-size' | transloco" [options]="sizeOptions" [emptyLabel]="'export.page-default' | transloco" [value]="store.pageSize()" [block]="true" (picked)="store.pageSize.set($event)" testId="page-size" />
              </div>
              <div wyon-field [label]="'export.page-margin' | transloco">
                <wyon-select [label]="'export.page-margin' | transloco" [options]="marginOptions" [emptyLabel]="'export.page-default' | transloco" [value]="store.pageMargin()" [block]="true" (picked)="store.pageMargin.set($event)" testId="page-margin" />
              </div>
            }

            <button type="button" wyon-button variant="primary" class="run" [disabled]="!store.canExport()" (click)="store.run()" data-testid="export-run">{{ 'export.run' | transloco }}</button>
            <div class="row wrap links">
              <a wyon-button variant="link" routerLink="/typography" data-testid="to-typography">{{ 'nav.typography' | transloco }}</a>
              <a wyon-button variant="link" routerLink="/feedback" data-testid="to-feedback">{{ 'nav.feedback' | transloco }}</a>
            </div>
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
        </div>
      </div>

      <h2>{{ 'export.snapshots' | transloco }}</h2>
      <p class="muted small">{{ 'export.snapshots-hint' | transloco }}</p>
      <div wyon-card variant="plain">
        <ul wyon-list data-testid="snapshots">
          @for (s of store.snapshots(); track s.exportId) {
            <li class="row wrap snapshot deletable" data-testid="snapshot" [attr.data-export]="s.exportId">
              <span class="grow row wrap">
                {{ s.createdAt | wyonDate }}
                <span class="muted small">{{ 'export.snapshot-texts' | transloco: { count: s.texts.length } }}</span>
                @if (s.targets.length > 0) {
                  <span wyon-chip>{{ s.targets.join(', ') }}</span>
                }
              </span>
              <wyon-delete-button [label]="'export.snapshot-delete' | transloco" testId="snapshot-delete" (pressed)="store.deleteSnapshot(s.exportId)" />
            </li>
          } @empty {
            <li wyon-empty class="snapshot" data-testid="snapshots-empty">{{ 'export.snapshots-empty' | transloco }}</li>
          }
        </ul>
      </div>
    </section>
  `,
  styles: `
    .formats { display: grid; grid-template-columns: repeat(auto-fit, minmax(8.5rem, 1fr)); gap: 0.6rem; }
    [wyon-card].format { padding: 0.7rem; min-height: 0; gap: 0.5rem; align-items: flex-start; text-align: left; font: inherit; }
    .format svg { flex: none; width: 1.5rem; height: 1.5rem; color: var(--muted); }
    .format-text { display: flex; flex-direction: column; gap: 0.1rem; min-width: 0; }
    .format:hover { border-color: var(--accent); }
    .format[aria-checked='true'] { border-color: var(--accent); background: var(--accent-soft); }
    .format[aria-checked='true'] svg { color: var(--accent); }
    .layout { display: grid; grid-template-columns: minmax(0, 1fr) 22rem; gap: 1.25rem; align-items: start; }
    .tree-head { padding: 0.5rem 0.75rem; border-bottom: 1px solid var(--border); }
    .layout ul[data-testid='selection-tree'] { display: flex; flex-direction: column; gap: 2px; margin: 0; padding: 0.5rem; }
    .tree-row .node-icon { margin-inline: 0.25rem 0.35rem; vertical-align: -0.18em; }
    .tree-row .title { font-weight: 500; overflow-wrap: anywhere; }
    .tree-row.section .title { font-weight: 700; }
    .tree-row.section .node-icon { color: var(--accent); }
    .options { display: flex; flex-direction: column; gap: 0.5rem; }
    .options ul:empty { display: none; }
    .add input { min-width: 0; }
    .run { justify-content: center; margin-top: 0.5rem; }
    .links { justify-content: center; gap: 1.25rem; font-size: 0.85rem; }
    .snapshot { padding: 0.5rem 0.75rem 0.5rem 1.1rem; margin: 0; }
    .snapshot + .snapshot { border-top: 1px solid var(--border); }
    @media (max-width: 62rem) { .layout { grid-template-columns: minmax(0, 1fr); } }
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
