import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { WyonError, type TextSummary, type TextVersionComparison, type TextVersionSummary } from '@wyon/core';
import { WYON_API } from '../core/api/wyon-api';
import { Notifier } from '../core/util/notifier';
import { Select, type SelectOption } from '../shared/ui/select';
import { formatTimestamp } from '../shared/ui/date-format';
import { buildDiffRows, type DiffRow } from './diff-rows';
import { Button } from '../shared/ui/button';
import { Checkbox } from '../shared/ui/checkbox';
import { Callout } from '../shared/ui/callout';
import { List } from '../shared/ui/list';
import { Card } from '../shared/ui/card';
import { PageHeader } from '../shared/ui/page-header';
import { Empty } from '../shared/ui/empty';

export type DiffMode = 'side' | 'inline';

export const VERSIONS_MODE_KEY = 'wyon.versions-mode';

function readMode(): DiffMode {
  try {
    return globalThis.localStorage?.getItem(VERSIONS_MODE_KEY) === 'inline' ? 'inline' : 'side';
  } catch {
    return 'side';
  }
}

/**
 * Versions of a text (versions.md): the list with the words added and removed (D73), the difference with the
 * current text side by side or inline (D80), and a fine restoration, block by block (D74).
 * Every restoration records the current prose first, so it can be undone.
 */
@Component({
  selector: 'wyon-versions',
  imports: [Empty, PageHeader, List, Callout, Card, Button, TranslocoPipe, RouterLink, Select, Checkbox],
  template: `
    <section class="page versions" data-testid="versions">
      <wyon-page-header [heading]="'versions.title' | transloco" actions>
        <div class="row">
          <span>{{ 'versions.text' | transloco }}</span>
          <wyon-select [label]="'versions.text' | transloco" [options]="textOptions()" emptyLabel="-" [value]="textId() ?? ''" (picked)="chooseText($event)" testId="version-text" />
        </div>
        @if (textId(); as id) {
          <a wyon-button [routerLink]="['/writing', id]" data-testid="edit-current">{{ 'versions.edit-current' | transloco }}</a>
        }
      </wyon-page-header>

      @if (!textId()) {
        <p wyon-empty data-testid="versions-pick">{{ 'versions.pick' | transloco }}</p>
      } @else {
        <div class="split">
          <div>
            <h2>{{ 'versions.list' | transloco }}</h2>
            @if (versions().length === 0) {
              <p wyon-empty data-testid="versions-empty">{{ 'versions.empty' | transloco }}</p>
            }
            <ul wyon-list variant="lines" data-testid="version-list">
              @for (v of versions(); track v.id) {
                <li [class.selected]="v.id === selected()">
                  <button type="button" wyon-button variant="ghost" left block (click)="select(v.id)" [attr.aria-pressed]="v.id === selected()" data-testid="version">
                    <span>{{ date(v.savedAt) }}</span>
                    <span class="small"><span class="added" data-testid="version-added">+{{ v.added }}</span> <span class="removed" data-testid="version-removed">-{{ v.removed }}</span></span>
                  </button>
                </li>
              }
            </ul>
          </div>

          <div>
            @if (conflict()) {
              <div wyon-callout variant="warn" role="alert" data-testid="versions-conflict">{{ 'versions.conflict' | transloco }}</div>
            }
            @if (comparison(); as c) {
              <div class="row wrap">
                <div role="group" class="row" [attr.aria-label]="'versions.mode' | transloco">
                  <button type="button" wyon-button [attr.aria-pressed]="mode() === 'side'" (click)="setMode('side')" data-testid="mode-side">{{ 'versions.mode-side' | transloco }}</button>
                  <button type="button" wyon-button [attr.aria-pressed]="mode() === 'inline'" (click)="setMode('inline')" data-testid="mode-inline">{{ 'versions.mode-inline' | transloco }}</button>
                </div>
                <span class="grow"></span>
                <button type="button" wyon-button [disabled]="chosen().size === 0 || busy()" (click)="takeChosen()" data-testid="take-selected">{{ 'versions.take-selected' | transloco: { count: chosen().size } }}</button>
                <button type="button" wyon-button variant="primary" [disabled]="c.hunks.length === 0 || busy()" (click)="takeAll()" data-testid="take-all">{{ 'versions.take-all' | transloco }}</button>
              </div>

              @if (c.hunks.length === 0) {
                <p wyon-empty data-testid="versions-identical">{{ 'versions.identical' | transloco }}</p>
              } @else {
                <p class="muted small">{{ 'versions.hint' | transloco }}</p>
                @if (mode() === 'side') {
                  <div wyon-card variant="plain" class="diff diff-side" data-testid="diff-side">
                    <div class="diff-head"><strong>{{ 'versions.version-col' | transloco }}</strong><span></span><strong>{{ 'versions.current-col' | transloco }}</strong></div>
                    @for (row of rows(); track $index) {
                      @if (row.kind === 'context') {
                        <div class="diff-row context"><p>{{ row.text }}</p><span></span><p>{{ row.text }}</p></div>
                      } @else {
                        <div class="diff-row hunk" data-testid="hunk">
                          <p class="ins" data-testid="hunk-previous">{{ row.previous }}</p>
                          <span class="diff-actions">
                            <wyon-checkbox [checked]="chosen().has(row.index)" (checkedChange)="toggle(row.index)" [ariaLabel]="'versions.choose' | transloco" testId="hunk-choose" />
                            <button type="button" wyon-button [disabled]="busy()" (click)="take([row.index])" data-testid="hunk-take">{{ 'versions.take' | transloco }}</button>
                          </span>
                          <p class="del" data-testid="hunk-current">{{ row.current }}</p>
                        </div>
                      }
                    }
                  </div>
                } @else {
                  <div wyon-card variant="plain" class="diff diff-inline" data-testid="diff-inline">
                    @for (row of rows(); track $index) {
                      @if (row.kind === 'context') {
                        <p class="context">{{ row.text }}</p>
                      } @else {
                        <p class="hunk" data-testid="hunk">
                          <wyon-checkbox [checked]="chosen().has(row.index)" (checkedChange)="toggle(row.index)" [ariaLabel]="'versions.choose' | transloco" testId="hunk-choose" />
                          @if (row.current) {
                            <del class="del" data-testid="hunk-current">{{ row.current }}</del>
                          }
                          @if (row.previous) {
                            <ins class="ins" data-testid="hunk-previous">{{ row.previous }}</ins>
                          }
                          <button type="button" wyon-button [disabled]="busy()" (click)="take([row.index])" data-testid="hunk-take">{{ 'versions.take' | transloco }}</button>
                        </p>
                      }
                    }
                  </div>
                }
              }
            } @else {
              <p wyon-empty data-testid="versions-select">{{ 'versions.select' | transloco }}</p>
            }
          </div>
        </div>
      }
    </section>
  `,
  styles: `
    .added { color: #1a7f37; }
    .removed { color: var(--danger); }
    .diff { margin-top: 0.75rem; }
    .diff p { margin: 0; white-space: pre-wrap; }
    .diff-head, .diff-row.context, .diff-row.hunk { display: grid; grid-template-columns: 1fr 7rem 1fr; gap: 0.5rem; padding: 0.4rem 0.6rem; }
    .diff-row.hunk { border-block: 1px solid var(--border); }
    .diff-actions { display: flex; flex-direction: column; gap: 0.25rem; align-items: center; }
    .diff-inline .context, .diff-inline .hunk { padding: 0.4rem 0.6rem; }
    .ins { background: color-mix(in srgb, #1a7f37 22%, transparent); text-decoration: none; }
    .del { background: color-mix(in srgb, var(--danger) 22%, transparent); }
    .diff .context { color: var(--muted); }
  `,
})
export class Versions {
  /** Text id, from the route. */
  readonly textId = input<string | undefined>(undefined);

  private readonly api = inject(WYON_API);
  private readonly notifier = inject(Notifier);
  private readonly router = inject(Router);
  private readonly transloco = inject(TranslocoService);

  protected readonly texts = signal<readonly TextSummary[]>([]);
  protected readonly textOptions = computed<SelectOption[]>(() => this.texts().map((t) => ({ id: t.id, label: t.title || t.id })));
  protected readonly versions = signal<readonly TextVersionSummary[]>([]);
  protected readonly selected = signal<string | null>(null);
  protected readonly comparison = signal<TextVersionComparison | null>(null);
  protected readonly rows = signal<readonly DiffRow[]>([]);
  protected readonly chosen = signal<ReadonlySet<number>>(new Set());
  protected readonly mode = signal<DiffMode>(readMode());
  protected readonly busy = signal(false);
  protected readonly conflict = signal(false);

  constructor() {
    void this.loadTexts();
    effect(() => {
      const id = this.textId();
      untracked(() => void this.openText(id));
    });
  }

  protected date(iso: string): string {
    return formatTimestamp(iso, this.transloco);
  }

  private async loadTexts(): Promise<void> {
    this.texts.set((await this.notifier.attempt(() => this.api.listTexts())) ?? []);
  }

  private async openText(id: string | undefined): Promise<void> {
    this.selected.set(null);
    this.comparison.set(null);
    this.rows.set([]);
    this.chosen.set(new Set());
    this.conflict.set(false);
    this.versions.set([]);
    if (id) {
      await this.loadVersions(id);
    }
  }

  private async loadVersions(id: string): Promise<void> {
    this.versions.set((await this.notifier.attempt(() => this.api.listTextVersions(id))) ?? []);
  }

  protected chooseText(id: string): void {
    void this.router.navigateByUrl(id ? `/versions/${id}` : '/versions');
  }

  protected setMode(mode: DiffMode): void {
    this.mode.set(mode);
    try {
      globalThis.localStorage?.setItem(VERSIONS_MODE_KEY, mode);
    } catch {
      // Storage unavailable: the choice only lasts for this screen.
    }
  }

  protected async select(versionId: string): Promise<void> {
    this.conflict.set(false);
    await this.compare(versionId);
  }

  private async compare(versionId: string): Promise<void> {
    const id = this.textId();
    if (!id) {
      return;
    }
    const comparison = await this.notifier.attempt(() => this.api.compareTextVersion(id, versionId));
    if (!comparison) {
      this.selected.set(null);
      this.comparison.set(null);
      return;
    }
    this.selected.set(versionId);
    this.comparison.set(comparison);
    this.rows.set(buildDiffRows(comparison.current, comparison.hunks));
    this.chosen.set(new Set());
  }

  protected toggle(index: number): void {
    this.chosen.update((set) => {
      const next = new Set(set);
      if (!next.delete(index)) {
        next.add(index);
      }
      return next;
    });
  }

  protected takeChosen(): Promise<void> {
    return this.take([...this.chosen()].sort((a, b) => a - b));
  }

  protected takeAll(): Promise<void> {
    return this.take((this.comparison()?.hunks ?? []).map((_, i) => i));
  }

  /**
   * Takes blocks of the old version into the current text (D74). A `conflict` means the text moved since the
   * comparison was drawn: nothing was written, the comparison is drawn again.
   */
  protected async take(indexes: readonly number[]): Promise<void> {
    const id = this.textId();
    const versionId = this.selected();
    if (!id || !versionId || indexes.length === 0) {
      return;
    }
    this.busy.set(true);
    try {
      await this.api.restoreTextHunks(id, versionId, indexes);
      this.conflict.set(false);
      this.notifier.info('versions.restored');
      await this.loadVersions(id);
    } catch (error) {
      this.notifier.error(error);
      this.conflict.set(error instanceof WyonError && error.code === 'conflict');
    } finally {
      this.busy.set(false);
    }
    await this.compare(versionId);
  }
}
