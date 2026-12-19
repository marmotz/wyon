import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import type { FeedbackItem, FeedbackKind, FeedbackRoundSummary, FeedbackStatus } from '@wyon/core';
import { ProjectState } from '../core/project/project-state';
import { Select, type SelectOption } from '../shared/ui/select';
import { formatSavedAt } from '../versions/diff-rows';
import { FeedbackStore } from './feedback-store';
import { Button } from '../shared/ui/button';
import { Field } from '../shared/ui/field';
import { Checkbox } from '../shared/ui/checkbox';
import { Chip } from '../shared/ui/chip';
import { Card } from '../shared/ui/card';
import { Callout } from '../shared/ui/callout';
import { List } from '../shared/ui/list';
import { Suggest } from '../shared/ui/suggest';
import { PageHeader } from '../shared/ui/page-header';
import { Empty } from '../shared/ui/empty';

const KINDS: readonly ('change' | 'comment')[] = ['change', 'comment'];
const STATUSES: readonly FeedbackStatus[] = ['open', 'accepted', 'refused', 'resolved'];

/** A proposal that changes the text (as opposed to a comment). */
export const isChange = (kind: FeedbackKind): boolean => kind !== 'comment';

/**
 * Retours space (word-exchange.md, collaboration.md): the rounds imported from annotated Word files, the author of
 * each annotation associated with a person of the project (D93), and for every item: accept, modify, refuse, reply,
 * resolve, or place it in a text by hand. Accepting records a version first, so it is always reversible.
 */
@Component({
  selector: 'wyon-feedback',
  imports: [Empty, PageHeader, List, Callout, Card, Chip, Button, TranslocoPipe, RouterLink, Select, Field, Checkbox, Suggest],
  template: `
    <section class="page feedback" data-testid="feedback">
      <wyon-page-header [heading]="'nav.feedback' | transloco" [hint]="'feedback.hint' | transloco" actions>
        <button type="button" wyon-button variant="primary" [disabled]="store.busy()" (click)="store.importWord()" data-testid="import-word">{{ 'feedback.import' | transloco }}</button>
        <a wyon-button routerLink="/export" data-testid="to-export">{{ 'nav.export' | transloco }}</a>
      </wyon-page-header>

      @if (store.rounds().length === 0) {
        <p wyon-empty data-testid="feedback-empty">{{ 'feedback.empty' | transloco }}</p>
      }

      @for (round of store.rounds(); track round.id) {
        <div wyon-card class="round" data-testid="round" [attr.data-round]="round.id">
          <div class="row wrap">
            <strong class="grow">{{ round.fileName || round.id }}</strong>
            <span class="muted small">{{ date(round.importedAt) }}</span>
            <span wyon-chip data-testid="round-open">{{ 'feedback.round-open' | transloco: { open: round.open, total: round.items } }}</span>
            @if (round.unattached > 0) {
              <span wyon-chip tone="danger" data-testid="round-unattached">{{ 'feedback.round-unattached' | transloco: { count: round.unattached } }}</span>
            }
            @if (round.exportId && !round.snapshotUsed) {
              <span wyon-chip data-testid="round-nosnapshot" [attr.title]="'feedback.no-snapshot-hint' | transloco">{{ 'feedback.no-snapshot' | transloco }}</span>
            }
            <button type="button" wyon-button variant="ghost" (click)="store.setFilter({ roundId: store.filter().roundId === round.id ? null : round.id })" [attr.aria-pressed]="store.filter().roundId === round.id" data-testid="round-filter">{{ 'feedback.round-show' | transloco }}</button>
            <button type="button" wyon-button variant="ghost-danger" (click)="store.deleteRound(round.id)" data-testid="round-delete">{{ 'feedback.round-delete' | transloco }}</button>
          </div>
          <ul wyon-list data-testid="authors">
            @for (author of round.authors; track author.name) {
              <li class="row wrap" data-testid="author" [attr.data-author]="author.name">
                <strong>{{ author.name }}</strong>
                <span class="muted small">{{ 'feedback.author-counts' | transloco: { changes: author.changes, comments: author.comments } }}</span>
                <label class="row">
                  <span class="small">{{ 'feedback.person' | transloco }}</span>
                  <wyon-suggest [suggestions]="store.persons()">
                    <input
                      type="text"
                      [value]="author.person ?? ''"
                      [placeholder]="'feedback.person-hint' | transloco"
                      (change)="map(round, author.name, $event)"
                      data-testid="author-person"
                    />
                  </wyon-suggest>
                </label>
              </li>
            }
          </ul>
        </div>
      }

      @if (store.rounds().length > 0) {
        <h2>{{ 'feedback.items' | transloco }}</h2>
        <div class="row wrap" role="search" data-testid="filters">
          <div class="row">
            <span class="small">{{ 'feedback.filter-person' | transloco }}</span>
            <wyon-select [label]="'feedback.filter-person' | transloco" [options]="personOptions()" [value]="store.filter().person ?? ''" [emptyLabel]="'feedback.all' | transloco" (picked)="store.setFilter({ person: $event })" testId="filter-person" />
          </div>
          <div class="row">
            <span class="small">{{ 'feedback.filter-type' | transloco }}</span>
            <wyon-select [label]="'feedback.filter-type' | transloco" [options]="typeOptions()" [value]="store.filter().type ?? ''" [emptyLabel]="'feedback.all' | transloco" (picked)="store.setFilter({ type: $event })" testId="filter-type" />
          </div>
          <div class="row">
            <span class="small">{{ 'feedback.filter-status' | transloco }}</span>
            <wyon-select [label]="'feedback.filter-status' | transloco" [options]="statusOptions()" [value]="store.filter().status ?? ''" [emptyLabel]="'feedback.all' | transloco" (picked)="store.setFilter({ status: $event })" testId="filter-status" />
          </div>
          <div class="row">
            <span class="small">{{ 'feedback.filter-text' | transloco }}</span>
            <wyon-select [label]="'feedback.filter-text' | transloco" [options]="textOptions()" [value]="store.filter().textId ?? ''" [emptyLabel]="'feedback.all' | transloco" (picked)="store.setFilter({ textId: $event })" testId="filter-text" />
          </div>
          <wyon-checkbox row [checked]="store.filter().unattached === true" (checkedChange)="store.setFilter({ unattached: $event })" testId="filter-unattached"><span class="small">{{ 'feedback.filter-unattached' | transloco }}</span></wyon-checkbox>
        </div>

        <div class="split">
          <ul wyon-list variant="lines" data-testid="item-list">
            @for (item of store.items(); track item.id) {
              <li [class.selected]="item.id === store.selectedId()">
                <button type="button" wyon-button variant="ghost" left block (click)="store.select(item.id)" [attr.aria-current]="item.id === store.selectedId()" data-testid="item" [attr.data-item]="item.id" [attr.data-status]="item.status">
                  <span class="row wrap">
                    <span wyon-chip>{{ 'feedback.kind.' + item.kind | transloco }}</span>
                    <span wyon-chip data-testid="item-status">{{ 'feedback.status.' + item.status | transloco }}</span>
                    <span class="small">{{ item.person ?? item.author }}</span>
                  </span>
                  <span class="excerpt">{{ summary(item) }}</span>
                  @if (item.textId === null) {
                    <span wyon-chip tone="danger" class="small">{{ 'feedback.unattached' | transloco }}</span>
                  } @else {
                    <span class="muted small">{{ store.titleOf(item.textId) }}</span>
                  }
                </button>
              </li>
            } @empty {
              <li wyon-empty data-testid="items-empty">{{ 'feedback.no-items' | transloco }}</li>
            }
          </ul>

          <div>
            @if (store.selected(); as item) {
              <article wyon-card data-testid="detail" [attr.data-item]="item.id">
                <div class="row wrap">
                  <h3 class="grow">{{ 'feedback.kind.' + item.kind | transloco }} - {{ item.person ?? item.author }}</h3>
                  <button type="button" wyon-button variant="ghost" (click)="store.move(-1)" data-testid="item-previous">{{ 'feedback.previous' | transloco }}</button>
                  <button type="button" wyon-button variant="ghost" (click)="store.move(1)" data-testid="item-next">{{ 'feedback.next' | transloco }}</button>
                </div>
                @if (item.textId; as id) {
                  <p class="small">
                    {{ 'feedback.in-text' | transloco }}
                    <a [routerLink]="['/writing', id]" data-testid="open-text">{{ store.titleOf(id) }}</a>
                    <span class="muted">({{ 'feedback.how.' + item.how | transloco }})</span>
                  </p>
                }

                @if (item.kind === 'comment') {
                  @if (item.anchor) {
                    <blockquote class="anchor" data-testid="anchor">{{ item.anchor }}</blockquote>
                  }
                  <p data-testid="comment-text">{{ item.text }}</p>
                } @else {
                  <p class="proposal" data-testid="proposal">
                    @if (item.before) {
                      <del class="del" data-testid="before">{{ item.before }}</del>
                    }
                    @if (item.after) {
                      <ins class="ins" data-testid="after">{{ item.after }}</ins>
                    }
                  </p>
                }

                @if (store.conflicts().has(item.id)) {
                  <div wyon-callout variant="warn" role="alert" data-testid="item-conflict">{{ 'feedback.conflict' | transloco }}</div>
                }

                @if (item.replies.length > 0) {
                  <ul wyon-list data-testid="replies">
                    @for (r of item.replies; track $index) {
                      <li class="small"><strong>{{ r.author }}</strong> <span class="muted">{{ date(r.date) }}</span><br />{{ r.text }}</li>
                    }
                  </ul>
                }

                @if (item.textId === null) {
                  <div class="row wrap" data-testid="attach">
                    <wyon-select [label]="'feedback.attach-to' | transloco" [options]="textOptions()" [value]="attachValue()" (picked)="attachTo.set($event)" testId="attach-text" />
                    <button type="button" wyon-button (click)="store.attach(item.id, attachValue())" data-testid="attach-button">{{ 'feedback.attach' | transloco }}</button>
                  </div>
                }

                @if (editing()) {
                  <label wyon-field [label]="'feedback.modify-label' | transloco">
                    <textarea rows="3" [value]="editText()" (input)="editText.set(value($event))" data-testid="modify-text"></textarea>
                  </label>
                  <div class="row">
                    <button type="button" wyon-button variant="primary" [disabled]="store.busy()" (click)="takeEdited(item)" data-testid="modify-take">{{ 'feedback.modify-take' | transloco }}</button>
                    <button type="button" wyon-button variant="ghost" (click)="editing.set(false)" data-testid="modify-cancel">{{ 'feedback.cancel' | transloco }}</button>
                  </div>
                }

                <div class="row wrap" data-testid="actions">
                  @if (item.status === 'open') {
                    <button type="button" wyon-button variant="primary" [disabled]="store.busy() || (isChange(item.kind) && item.textId === null)" (click)="store.accept(item.id)" data-testid="accept">{{ 'feedback.accept' | transloco }}</button>
                    @if (isChange(item.kind)) {
                      <button type="button" wyon-button [disabled]="item.textId === null" (click)="startEdit(item)" data-testid="modify">{{ 'feedback.modify' | transloco }}</button>
                    }
                    <button type="button" wyon-button (click)="store.refuse(item.id)" data-testid="refuse">{{ 'feedback.refuse' | transloco }}</button>
                    @if (item.kind === 'comment') {
                      <button type="button" wyon-button (click)="store.resolve(item.id)" data-testid="resolve">{{ 'feedback.resolve' | transloco }}</button>
                    }
                  } @else {
                    <button type="button" wyon-button (click)="store.reopen(item.id)" data-testid="reopen">{{ 'feedback.reopen' | transloco }}</button>
                  }
                </div>

                <label wyon-field [label]="'feedback.reply' | transloco">
                  <textarea rows="2" [value]="replyText()" (input)="replyText.set(value($event))" data-testid="reply-text"></textarea>
                </label>
                <button type="button" wyon-button [disabled]="replyText().trim() === ''" (click)="sendReply(item)" data-testid="reply-send">{{ 'feedback.reply-send' | transloco }}</button>
              </article>
            } @else {
              <p wyon-empty>{{ 'feedback.select' | transloco }}</p>
            }
          </div>
        </div>
      }

      <h2>{{ 'feedback.snapshots' | transloco }}</h2>
      <p class="muted small">{{ 'feedback.snapshots-hint' | transloco }}</p>
      <ul wyon-list variant="lines" data-testid="snapshots">
        @for (s of store.snapshots(); track s.exportId) {
          <li class="row wrap" data-testid="snapshot" [attr.data-export]="s.exportId">
            <span class="grow">
              {{ date(s.createdAt) }}
              <span class="muted small">{{ 'feedback.snapshot-texts' | transloco: { count: s.texts.length } }}</span>
              @if (s.targets.length > 0) {
                <span wyon-chip>{{ s.targets.join(', ') }}</span>
              }
            </span>
            <button type="button" wyon-button variant="ghost-danger" (click)="store.deleteSnapshot(s.exportId)" data-testid="snapshot-delete">{{ 'feedback.snapshot-delete' | transloco }}</button>
          </li>
        } @empty {
          <li wyon-empty data-testid="snapshots-empty">{{ 'feedback.snapshots-empty' | transloco }}</li>
        }
      </ul>
    </section>
  `,
  styles: `
    .round { margin: 0.5rem 0; }
    .anchor { margin: 0.5rem 0; padding-left: 0.75rem; border-left: 3px solid var(--border); color: var(--muted); }
    .proposal { white-space: pre-wrap; }
    .ins { background: color-mix(in srgb, #1a7f37 22%, transparent); text-decoration: none; }
    .del { background: color-mix(in srgb, var(--danger) 22%, transparent); }
  `,
})
export class Feedback {
  protected readonly store = inject(FeedbackStore);
  private readonly project = inject(ProjectState);
  private readonly transloco = inject(TranslocoService);

  private readonly lang = toSignal(this.transloco.langChanges$);
  protected readonly personOptions = computed<SelectOption[]>(() => this.store.people().map((p) => ({ id: p, label: p })));
  protected readonly typeOptions = computed<SelectOption[]>(() => {
    this.lang();
    return KINDS.map((k) => ({ id: k, label: this.transloco.translate(`feedback.type.${k}`) }));
  });
  protected readonly statusOptions = computed<SelectOption[]>(() => {
    this.lang();
    return STATUSES.map((s) => ({ id: s, label: this.transloco.translate(`feedback.status.${s}`) }));
  });
  protected readonly textOptions = computed<SelectOption[]>(() => this.store.texts().map((t) => ({ id: t.id, label: t.title || t.id })));
  protected readonly attachTo = signal('');
  /** Text the selected item will be attached to: the one picked, else the first of the project. */
  protected readonly attachValue = computed(() => this.attachTo() || this.store.texts()[0]?.id || '');
  protected readonly isChange = isChange;
  protected readonly editing = signal(false);
  protected readonly editText = signal('');
  protected readonly replyText = signal('');

  constructor() {
    effect(() => {
      this.project.revision();
      untracked(() => void this.store.load());
    });
    effect(() => {
      this.store.selectedId();
      untracked(() => {
        this.editing.set(false);
        this.replyText.set('');
        this.attachTo.set('');
      });
    });
  }

  protected value(event: Event): string {
    return (event.target as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement).value;
  }

  protected date(iso: string): string {
    return iso === '' ? '' : formatSavedAt(iso, this.transloco.getActiveLang());
  }

  protected summary(item: FeedbackItem): string {
    if (item.kind === 'comment') {
      return item.text ?? '';
    }
    return [item.before, item.after].filter((s) => s).join(' → ');
  }

  protected map(round: FeedbackRoundSummary, author: string, event: Event): void {
    void this.store.mapAuthor(round.id, author, this.value(event));
  }

  protected startEdit(item: FeedbackItem): void {
    this.editText.set(item.after ?? '');
    this.editing.set(true);
  }

  protected async takeEdited(item: FeedbackItem): Promise<void> {
    if (await this.store.accept(item.id, this.editText())) {
      this.editing.set(false);
    }
  }

  protected async sendReply(item: FeedbackItem): Promise<void> {
    if (await this.store.reply(item.id, this.replyText())) {
      this.replyText.set('');
    }
  }
}
