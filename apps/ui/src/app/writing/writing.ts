import { DestroyRef, Component, ElementRef, afterNextRender, computed, effect, inject, input, signal, untracked, viewChild, type OnDestroy } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { SHEET_TYPES, type ContextMenuRequest, type SheetType, type ProgressView, type TypographyProfile } from '@wyon/core';
import { TiptapEditorDirective } from 'ngx-tiptap';
import { BibleStore } from '../bible/bible-store';
import { WYON_API } from '../core/api/wyon-api';
import { CommandRegistry } from '../core/commands/command-registry';
import { ProjectState } from '../core/project/project-state';
import { UiPrefs } from '../core/settings/ui-prefs';
import { debounced } from '../core/util/debounce';
import { Notifier } from '../core/util/notifier';
import { Select, type SelectOption } from '../shared/ui/select';
import { TypeSelect } from '../shared/ui/type-select';
import { Autocomplete } from '../shared/ui/autocomplete';
import { fold } from '../shared/ui/match-segments';
import { SheetPanelService } from '../shell/panel/sheet-panel.service';
import { FeedbackStore } from '../feedback/feedback-store';
import { EditorController, type MarginItem } from './editor-controller';
import { EDITOR_FONTS, EDITOR_THEMES, EDITOR_WIDTHS, EditorPrefs, LINE_RANGE, SIZE_RANGE, type EditorTheme } from './editor-prefs';
import { sheetIdOfHref } from './format/editor-factory';
import type { NoteKind } from './format/note-syntax';
import { WritingService, type OpenTab } from './writing.service';
import { Button } from '../shared/ui/button';
import { Tabs, type TabItem } from '../shared/ui/tabs';
import { Field } from '../shared/ui/field';
import { Checkbox } from '../shared/ui/checkbox';
import { ContextMenu } from '../shared/ui/context-menu';
import { Dialog } from '../shared/ui/dialog';
import { DeleteButton } from '../shared/ui/delete-button';
import { Card } from '../shared/ui/card';
import { List } from '../shared/ui/list';
import { TitleField } from '../shared/ui/title-field';
import { Empty } from '../shared/ui/empty';
import { textGroups } from './writing-groups';
import type { TextRemoval } from './writing-removal';
import { Confirm } from '../shared/ui/confirm';
import { WritingHome } from './writing-home';
import { WritingOutline } from './writing-outline';

const SAVE_DELAY_MS = 800;
const CARD_GAP = 8;

/**
 * Writing space (writing.md): one text at a time, tabs to move between open texts, the sheet panel beside it,
 * notes and comments in the margin, the writing aids on the side. Everything can be done from the keyboard:
 * the commands are registered in `writing-commands.ts`.
 */
@Component({
  selector: 'wyon-writing',
  imports: [Confirm, DeleteButton, Empty, TitleField, WritingHome, WritingOutline, List, Card, Autocomplete, ContextMenu, Dialog, Button, Tabs, TiptapEditorDirective, TranslocoPipe, Select, TypeSelect, Field, Checkbox],
  host: {
    '(window:resize)': 'layoutMargin()',
  },
  template: `
    <section
      class="writing"
      [attr.data-editor-theme]="theme()"
      [attr.data-width]="prefs.prefs().width"
      [class.justify]="prefs.prefs().justify"
      [style.--editor-font]="fontStack()"
      [style.--editor-size.px]="prefs.prefs().size"
      [style.--editor-line]="prefs.prefs().lineHeight"
      data-testid="writing"
    >
      <div class="writing-body" [hidden]="!writing.activeId()">
        @if (sidePanel() === 'outline') {
          <aside class="assist outline" [attr.aria-label]="'writing.outline.title' | transloco" data-testid="outline">
            <wyon-writing-outline [groups]="groups()" [active]="writing.activeId()" [words]="controller.words()" (picked)="openText($event)" (removeAsked)="askRemoval($event)" />
          </aside>
        }
        <div class="writing-main">
          @if (writing.activeId()) {
            <wyon-tabs
              variant="document"
              [label]="'writing.tabs' | transloco"
              [items]="tabItems()"
              [active]="writing.activeId()"
              (picked)="writing.activate($event)"
              (closed)="writing.close($event)"
              [reorderable]="true"
              (moved)="writing.move($event.id, $event.index)"
              data-testid="tabs"
            >
              <button type="button" wyon-button variant="primary" class="tab-new" (click)="writing.newText()" data-testid="new-text">+ {{ 'writing.new-text' | transloco }}</button>
            </wyon-tabs>
          }
          <div class="writing-bar row wrap">
            <div class="tools row wrap" role="toolbar" [attr.aria-label]="'writing.tool.label' | transloco">
              <button type="button" wyon-button variant="ghost" size="sm" (mousedown)="$event.preventDefault()" (click)="controller.toggleBold()" [attr.aria-pressed]="controller.formats().bold" [attr.aria-label]="'cmd.writing.bold' | transloco" [title]="'cmd.writing.bold' | transloco" data-testid="tool-bold"><b>{{ 'writing.tool.bold-mark' | transloco }}</b></button>
              <button type="button" wyon-button variant="ghost" size="sm" (mousedown)="$event.preventDefault()" (click)="controller.toggleItalic()" [attr.aria-pressed]="controller.formats().italic" [attr.aria-label]="'cmd.writing.italic' | transloco" [title]="'cmd.writing.italic' | transloco" data-testid="tool-italic"><i>I</i></button>
              <span class="sep" aria-hidden="true"></span>
              <button type="button" wyon-button variant="ghost" size="sm" (mousedown)="$event.preventDefault()" (click)="controller.setHeading(1)" [attr.aria-pressed]="controller.formats().heading" data-testid="tool-heading">{{ 'writing.tool.title' | transloco }}</button>
              <button type="button" wyon-button variant="ghost" size="sm" (mousedown)="$event.preventDefault()" (click)="controller.sceneBreak()" data-testid="tool-scene">{{ 'writing.tool.scene' | transloco }}</button>
              <button type="button" wyon-button variant="ghost" size="sm" (mousedown)="$event.preventDefault()" (click)="controller.addNote('footnote')" data-testid="tool-footnote">{{ 'writing.tool.note' | transloco }}</button>
              <button type="button" wyon-button variant="ghost" size="sm" (mousedown)="$event.preventDefault()" (click)="controller.addNote('author')" data-testid="tool-author-note">{{ 'writing.tool.author-note' | transloco }}</button>
              <button type="button" wyon-button variant="ghost" size="sm" (mousedown)="$event.preventDefault()" (click)="controller.addComment()" [disabled]="!controller.hasSelection()" data-testid="tool-comment">{{ 'writing.tool.comment' | transloco }}</button>
              <button type="button" wyon-button variant="ghost" size="sm" (mousedown)="$event.preventDefault()" (click)="openLink()" data-testid="tool-link">{{ 'writing.tool.link' | transloco }}</button>
              <span class="sep" aria-hidden="true"></span>
              <button type="button" wyon-button variant="ghost" size="sm" (mousedown)="$event.preventDefault()" (click)="writing.reapplyProfile()" [title]="'cmd.writing.reapply-profile' | transloco" data-testid="tool-typography">{{ 'writing.tool.typography' | transloco }}</button>
            </div>
            <span class="grow"></span>
            <span class="muted small save-state" role="status" data-testid="save-state">{{ writing.saveState() === 'idle' ? '' : ('writing.save.' + writing.saveState() | transloco) }}</span>
            <button type="button" wyon-button variant="ghost" size="sm" [attr.aria-pressed]="sidePanel() === 'outline'" (click)="toggleOutline()" data-testid="outline-toggle">
              {{ 'writing.outline.title' | transloco }}
            </button>
            <button type="button" wyon-button variant="ghost" size="sm" [attr.aria-pressed]="sidePanel() === 'assist'" (click)="prefs.togglePanel('assist')" data-testid="assist-toggle">
              {{ 'writing.assist.title' | transloco }}
            </button>
            <button type="button" wyon-button variant="ghost" size="sm" [attr.aria-pressed]="sidePanel() === 'appearance'" (click)="prefs.togglePanel('appearance')" data-testid="appearance-toggle">
              {{ 'writing.appearance.title' | transloco }}
            </button>
          </div>

          <div class="scroller" #scroller>
            <div class="page-sheet" #pageSheet [class.has-notes]="controller.margin().length > 0">
              <div class="manuscript">
                <p class="page-kicker" data-testid="page-kicker">{{ kicker() }}</p>
                <wyon-title-field
                  [label]="'writing.title-label' | transloco"
                  [placeholder]="'writing.untitled' | transloco"
                  [value]="title()"
                  (committed)="renameText($event)"
                  (keydown.enter)="controller.focus()"
                  testId="text-title"
                />
                <tiptap-editor
                  [editor]="controller.editor"
                  class="editor"
                  [attr.aria-label]="'writing.editor-label' | transloco"
                  (contextmenu)="rememberMenuPlace($event)"
                  (click)="onEditorClick($event)"
                  [attr.data-loaded]="loaded()"
                  data-testid="editor"
                />
              </div>
            <aside class="margin" [attr.aria-label]="'writing.margin' | transloco" data-testid="margin">
              @for (item of controller.margin(); track item.key) {
                <div
                  class="margin-item"
                  [attr.data-entry]="item.key"
                  [class.placed]="tops().has(item.key)"
                  [style.top.px]="tops().get(item.key) ?? null"
                  [attr.data-kind]="item.kind"
                  [class.done]="item.done"
                  data-testid="margin-item"
                >
                  @if (item.review; as review) {
                    <div class="margin-head">
                      <button type="button" wyon-button variant="ghost" size="sm" class="margin-go" [disabled]="!item.range" (click)="controller.reveal(item)" [title]="'writing.note.go' | transloco" data-testid="margin-go">
                        <span class="note-icon" aria-hidden="true"></span> {{ 'writing.note.feedback' | transloco }} {{ item.n }} - {{ review.author }}
                      </button>
                    </div>
                    <div class="margin-review" data-testid="margin-review">
                      @if (!item.range && review.anchor) {
                        <blockquote>{{ review.anchor }}</blockquote>
                        <p class="muted small" data-testid="margin-lost">{{ 'writing.note.passage-lost' | transloco }}</p>
                      }
                      <p>{{ review.text }}</p>
                      @for (reply of review.replies; track $index) {
                        <p class="small"><strong>{{ reply.author }}</strong> {{ reply.text }}</p>
                      }
                    </div>
                    <div class="margin-foot">
                      <button type="button" wyon-button variant="ghost" size="sm" (click)="resolveReview(item.id)" data-testid="margin-resolve">{{ 'feedback.resolve' | transloco }}</button>
                      <button type="button" wyon-button variant="ghost" size="sm" class="margin-convert" (click)="openReview(item.id)" data-testid="margin-open-feedback">{{ 'writing.note.open-feedback' | transloco }}</button>
                    </div>
                  } @else {
                    <div class="margin-head">
                      <button type="button" wyon-button variant="ghost" size="sm" class="margin-go" (click)="controller.reveal(item)" [title]="'writing.note.go' | transloco" data-testid="margin-go">
                        <span class="note-icon" aria-hidden="true"></span> {{ 'writing.note.' + item.kind | transloco }} {{ item.n }}
                      </button>
                      <wyon-delete-button [label]="'writing.note.remove' | transloco" testId="margin-remove" (pressed)="removeItem(item)" />
                    </div>
                    <textarea
                      rows="1"
                      class="margin-text"
                      [attr.data-key]="item.key"
                      [attr.aria-label]="'writing.note.text-label' | transloco"
                      [placeholder]="'writing.note.placeholder' | transloco"
                      [value]="item.text"
                      (input)="onMarginInput(item, $event)"
                      (change)="onMarginChange(item, $event)"
                      (keydown.enter)="$event.preventDefault(); controller.focus()"
                      (keydown.escape)="controller.focus()"
                      data-testid="margin-text"
                    ></textarea>
                    @if (item.kind !== 'comment') {
                      <div class="margin-foot">
                        @if (item.kind !== 'footnote') {
                          <wyon-checkbox row small [checked]="item.done" (checkedChange)="controller.toggleNoteDone(item.id)" testId="margin-done">{{ 'writing.note.done' | transloco }}</wyon-checkbox>
                        }
                        @if (item.kind !== 'review') {
                          <button type="button" wyon-button variant="ghost" size="sm" class="margin-convert" (click)="convert(item)" data-testid="margin-convert">
                            {{ (item.kind === 'footnote' ? 'writing.note.to-author' : 'writing.note.to-footnote') | transloco }}
                          </button>
                        }
                      </div>
                    }
                  }
                </div>
              }
            </aside>
            </div>
          </div>

          <div class="writing-status">
            <span role="status" data-testid="word-count">{{ 'writing.words' | transloco: { count: controller.words() } }}</span>
            @if (position(); as at) {
              <span data-testid="text-position">{{ 'writing.position' | transloco: at }}</span>
            }
            @if (progress()?.goals?.daily; as goal) {
              <progress [max]="goal.target" [value]="goal.done" [attr.aria-label]="'progress.goal-daily' | transloco"></progress>
              <span data-testid="daily-goal">{{ 'writing.daily-goal' | transloco: { done: goal.done, target: goal.target } }}</span>
            }
          </div>
        </div>

        @if (sidePanel() === 'appearance') {
          <aside class="assist appearance" [attr.aria-label]="'writing.appearance.title' | transloco" data-testid="appearance">
            <h2>{{ 'writing.appearance.title' | transloco }}</h2>
            <div wyon-field [label]="'writing.appearance.theme' | transloco">
              <wyon-select [label]="'writing.appearance.theme' | transloco" [options]="themeOptions()" [value]="prefs.prefs().theme" [block]="true" (picked)="prefs.set({ theme: $any($event) })" testId="pref-theme" />
            </div>
            <div wyon-field [label]="'writing.appearance.font' | transloco">
              <wyon-select [label]="'writing.appearance.font' | transloco" [options]="fontOptions" [value]="prefs.prefs().font" [block]="true" (picked)="prefs.set({ font: $any($event) })" testId="pref-font" />
            </div>
            <div wyon-field [label]="'writing.appearance.size' | transloco">
              <div class="slider">
                <input type="range" [attr.aria-label]="'writing.appearance.size' | transloco" [min]="size.min" [max]="size.max" [step]="size.step" [value]="prefs.prefs().size" (input)="prefs.set({ size: num($event) })" data-testid="pref-size" />
                <input type="number" [attr.aria-label]="'writing.appearance.size' | transloco" [min]="size.min" [max]="size.max" [step]="size.step" [value]="prefs.prefs().size" (change)="typeNumber('size', $event)" data-testid="pref-size-value" />
              </div>
            </div>
            <div wyon-field [label]="'writing.appearance.line' | transloco">
              <div class="slider">
                <input type="range" [attr.aria-label]="'writing.appearance.line' | transloco" [min]="line.min" [max]="line.max" [step]="line.step" [value]="prefs.prefs().lineHeight" (input)="prefs.set({ lineHeight: num($event) })" data-testid="pref-line" />
                <input type="number" [attr.aria-label]="'writing.appearance.line' | transloco" [min]="line.min" [max]="line.max" [step]="line.step" [value]="prefs.prefs().lineHeight" (change)="typeNumber('lineHeight', $event)" data-testid="pref-line-value" />
              </div>
            </div>
            <div wyon-field [label]="'writing.appearance.width' | transloco">
              <wyon-select [label]="'writing.appearance.width' | transloco" [options]="widthOptions()" [value]="prefs.prefs().width" [block]="true" (picked)="prefs.set({ width: $any($event) })" testId="pref-width" />
            </div>
            <wyon-checkbox row [checked]="prefs.prefs().justify" (checkedChange)="prefs.set({ justify: $event })" testId="pref-justify">{{ 'writing.appearance.justify' | transloco }}</wyon-checkbox>
          </aside>
        } @else if (sidePanel() === 'assist') {
          <aside class="assist" [attr.aria-label]="'writing.assist.title' | transloco" data-testid="assist">
            <h2>{{ 'writing.assist.title' | transloco }}</h2>
            <div class="column">
              <wyon-checkbox row [checked]="prefs.prefs().repetitions" (checkedChange)="prefs.set({ repetitions: $event })" testId="assist-repetitions">{{ 'writing.assist.repetitions' | transloco }}</wyon-checkbox>
              <wyon-checkbox row [checked]="prefs.prefs().weakWords" (checkedChange)="prefs.set({ weakWords: $event })" testId="assist-weak">{{ 'writing.assist.weak' | transloco }}</wyon-checkbox>
              <wyon-checkbox row [checked]="prefs.prefs().tips" (checkedChange)="prefs.set({ tips: $event })" testId="assist-tips">{{ 'writing.assist.tips' | transloco }}</wyon-checkbox>
            </div>
            @if (prefs.prefs().repetitions) {
              <h3>{{ 'writing.assist.repetitions' | transloco }}</h3>
              <ul wyon-list data-testid="repetitions">
                @for (rep of repetitions(); track rep.key) {
                  <li>
                    <button type="button" wyon-button variant="link" (click)="goToRepetition(rep.key)" data-testid="repetition">
                      {{ rep.key }} <span class="muted small">{{ 'writing.assist.times' | transloco: { count: rep.occurrences.length } }}</span>
                    </button>
                  </li>
                } @empty {
                  <li wyon-empty class="small" data-testid="repetitions-empty">{{ 'writing.assist.none' | transloco }}</li>
                }
              </ul>
            }
            @if (prefs.prefs().weakWords) {
              <h3>{{ 'writing.assist.weak' | transloco }}</h3>
              <p class="small" data-testid="weak-summary">{{ 'writing.assist.weak-count' | transloco: { adverbs: weak().adverbs, fillers: weak().fillers } }}</p>
            }
            @if (prefs.prefs().tips) {
              <h3>{{ 'writing.assist.tips' | transloco }}</h3>
              <ul wyon-list data-testid="tips">
                @for (tip of tips(); track tip.id) {
                  <li wyon-card class="tip" data-testid="tip">
                    <strong>{{ 'tip.' + tip.id + '.title' | transloco }}</strong>
                    <p class="small">{{ 'tip.' + tip.id + '.body' | transloco }}</p>
                    <button type="button" wyon-button variant="ghost" class="small" (click)="dismissTip(tip.id)" data-testid="tip-dismiss">{{ 'writing.assist.dismiss' | transloco }}</button>
                  </li>
                } @empty {
                  <li wyon-empty class="small" data-testid="tips-empty">{{ 'writing.assist.no-tip' | transloco }}</li>
                }
              </ul>
            }
          </aside>
        }
      </div>

      @if (!writing.activeId()) {
        <div class="writing-home" data-testid="writing-empty">
          <wyon-writing-home class="page" [view]="progress()" [groups]="groups()" (picked)="openText($event)" (newText)="writing.newText()" (removeAsked)="askRemoval($event)" />
        </div>
      }

      <wyon-confirm
        #confirmRemoval
        testId="text-delete-confirm"
        [message]="'writing.text.delete-confirm' | transloco: { title: removal()?.title || ('writing.untitled' | transloco) }"
        [confirmLabel]="'writing.text.delete' | transloco"
        (confirmed)="removeText()"
      />

      @if (menu(); as m) {
        <wyon-context-menu [x]="m.x" [y]="m.y" testId="context-menu" (closed)="menu.set(null)">
          @for (entry of menuEntries; track entry.id) {
            <button type="button" role="menuitem" wyon-button variant="ghost" left block (click)="runCommand(entry.id)" data-testid="menu-entry">{{ entry.labelKey | transloco }}</button>
          }
        </wyon-context-menu>
      }

      @if (writing.dialog() === 'link') {
        <wyon-dialog [label]="'writing.link.title' | transloco" testId="link-overlay" (closed)="closeDialog()">
            <h2>{{ 'writing.link.title' | transloco }}</h2>
            <wyon-autocomplete
              [items]="linkResults()"
              [label]="'writing.link.search' | transloco"
              [(query)]="linkQuery"
              (chosen)="chooseSheet($event.id)"
              [emptyText]="'writing.link.none' | transloco"
              testId="link-search"
              optionTestId="link-result"
              emptyTestId="link-empty"
            >
              <ng-template let-sheet>
                <span class="grow">{{ sheet.title || ('sheet.untitled' | transloco) }}</span>
                <span class="muted small">{{ 'sheet.type.' + sheet.type | transloco }}</span>
              </ng-template>
            </wyon-autocomplete>
            <div class="row">
              <button type="button" wyon-button (click)="openCreate()" data-testid="link-create">{{ 'writing.sheet.create-title' | transloco }}</button>
              <span class="grow"></span>
              <button type="button" wyon-button variant="ghost" (click)="closeDialog()">{{ 'common.cancel' | transloco }}</button>
            </div>
        </wyon-dialog>
      }

      @if (writing.dialog() === 'create-sheet') {
        <wyon-dialog [label]="'writing.sheet.create-title' | transloco" testId="create-overlay" (closed)="closeDialog()">
          <form (submit)="createSheet($event)">
            <h2>{{ 'writing.sheet.create-title' | transloco }}</h2>
            <div class="row wrap">
              <wyon-type-select data-autofocus [types]="sheetTypes" [label]="'sheet.type-label' | transloco" [(value)]="newType" testId="new-sheet-type" />
              <input type="text" class="grow" [attr.aria-label]="'sheet.title' | transloco" [value]="newTitle()" (input)="newTitle.set(text($event))" data-testid="new-sheet-title" />
            </div>
            <div class="row">
              <button type="submit" wyon-button variant="primary" data-testid="new-sheet-submit">{{ 'sheet.create' | transloco }}</button>
              <button type="button" wyon-button variant="ghost" (click)="closeDialog()">{{ 'common.cancel' | transloco }}</button>
            </div>
          </form>
        </wyon-dialog>
      }
    </section>
  `,
})
export class Writing implements OnDestroy {
  /** Id of the text, from the route `/writing/:id`. */
  readonly id = input<string | undefined>(undefined);

  protected readonly writing = inject(WritingService);
  protected readonly prefs = inject(EditorPrefs);
  private readonly api = inject(WYON_API);
  private readonly router = inject(Router);
  private readonly project = inject(ProjectState);
  private readonly bible = inject(BibleStore);
  private readonly panel = inject(SheetPanelService);
  private readonly notifier = inject(Notifier);
  private readonly feedback = inject(FeedbackStore);
  private readonly uiPrefs = inject(UiPrefs);
  private readonly registry = inject(CommandRegistry);
  private readonly transloco = inject(TranslocoService);

  private readonly lang = toSignal(this.transloco.langChanges$);
  protected readonly tabItems = computed<TabItem[]>(() => {
    this.lang();
    return this.writing.tabs().map((tab) => {
      const title = tab.title || this.transloco.translate('writing.untitled');
      return { id: tab.id, label: title, testId: 'tab', closeLabel: this.transloco.translate('writing.tab-close', { title }) };
    });
  });
  protected readonly themeOptions = computed<SelectOption[]>(() => {
    this.lang();
    return EDITOR_THEMES.map((t) => ({ id: t, label: this.transloco.translate(`writing.theme.${t}`) }));
  });
  protected readonly fontOptions: readonly SelectOption[] = EDITOR_FONTS.map((f) => ({ id: f.id, label: f.name }));
  protected readonly widthOptions = computed<SelectOption[]>(() => {
    this.lang();
    return EDITOR_WIDTHS.map((w) => ({ id: w, label: this.transloco.translate(`writing.width.${w}`) }));
  });
  protected readonly size = SIZE_RANGE;
  protected readonly line = LINE_RANGE;
  protected readonly sheetTypes = SHEET_TYPES;
  protected readonly menuEntries = [
    { id: 'writing.link.sheet', labelKey: 'cmd.writing.link-sheet' },
    { id: 'writing.sheet.create', labelKey: 'cmd.writing.create-sheet' },
    { id: 'writing.note.footnote', labelKey: 'cmd.writing.footnote' },
    { id: 'writing.note.author', labelKey: 'cmd.writing.author-note' },
    { id: 'writing.comment.add', labelKey: 'cmd.writing.comment' },
  ] as const;

  protected readonly title = signal('');
  protected readonly removal = signal<TextRemoval | null>(null);
  private readonly confirmRemoval = viewChild.required<Confirm>('confirmRemoval');
  /** True once the body of the open text is in the editor: what was typed before would be replaced by it. */
  protected readonly loaded = signal(false);
  protected readonly progress = signal<ProgressView | null>(null);
  protected readonly groups = computed(() => {
    const view = this.progress();
    return view ? textGroups(view) : [];
  });
  /** Where the open text stands among all the texts. */
  protected readonly position = computed(() => {
    const ids = this.groups().flatMap((g) => g.texts.map((t) => t.id));
    const index = ids.indexOf(this.writing.activeId() ?? '');
    return index < 0 ? null : { index: index + 1, total: ids.length };
  });
  protected readonly kicker = computed(() => {
    this.lang();
    const group = this.groups().find((g) => g.texts.some((t) => t.id === this.writing.activeId()));
    if (!group) return '';
    return group.unplaced ? this.transloco.translate('writing.outline.unplaced') : group.path.join(' · ');
  });
  /** What the side column shows: one thing at a time. */
  protected readonly sidePanel = computed(() => {
    const { appearanceOpen, assistOpen, outlineOpen } = this.prefs.prefs();
    return appearanceOpen ? 'appearance' : assistOpen ? 'assist' : outlineOpen ? 'outline' : null;
  });
  protected readonly menu = signal<{ x: number; y: number } | null>(null);
  protected readonly tops = signal<ReadonlyMap<string, number>>(new Map());
  protected readonly dismissedTips = signal<ReadonlySet<string>>(new Set());
  protected readonly linkQuery = signal('');
  protected readonly newType = signal<SheetType>('character');
  protected readonly newTitle = signal('');

  protected readonly controller: EditorController = new EditorController({
    onEdit: () => {
      this.dirty = true;
      this.saver.call();
    },
  });

  private readonly pageSheet = viewChild<ElementRef<HTMLElement>>('pageSheet');

  /** Where the editor was right clicked, until the shell says what is under the pointer. */
  private menuPlace: { x: number; y: number } | null = null;
  private current: string | null = null;
  private dirty = false;
  private loadToken = 0;
  private chain: Promise<unknown> = Promise.resolve();
  private lastActive: string | null = this.writing.activeId();
  private readonly saver = debounced(() => void this.flush(), SAVE_DELAY_MS);
  private readonly layoutSoon = debounced(() => this.layoutMargin(), 60);
  private readonly repetitionCursor = new Map<string, number>();

  protected readonly theme = signal<EditorTheme | 'light' | 'dark'>('paper');
  protected readonly repetitions = signal<readonly { key: string; occurrences: readonly { start: number; end: number }[] }[]>([]);
  protected readonly weak = signal({ adverbs: 0, fillers: 0 });
  protected readonly tips = signal<readonly { id: string }[]>([]);

  constructor() {
    inject(DestroyRef).onDestroy(this.api.onContextMenu((request) => this.openMenu(request)));
    this.writing.controller.set(this.controller);
    this.writing.hooks = { flush: () => this.flush(), reload: () => this.reload() };

    // The route names a text: open it. A route without text restores the one that was open.
    effect(() => {
      const id = this.id();
      untracked(() => {
        if (id) {
          void this.writing.open(id);
        } else if (this.writing.activeId()) {
          void this.router.navigate(['/writing', this.writing.activeId()], { replaceUrl: true });
        }
      });
    });
    effect(() => {
      const active = this.writing.activeId();
      untracked(() => {
        if (active !== this.lastActive) {
          this.lastActive = active;
          if (active !== this.id()) {
            void this.router.navigate(active ? ['/writing', active] : ['/writing'], { replaceUrl: true });
          }
        }
        void this.show(active);
      });
    });

    // Appearance: `auto` follows the application theme.
    effect(() => {
      const chosen = this.prefs.prefs().theme;
      this.theme.set(chosen === 'auto' ? (this.uiPrefs.prefs().theme === 'dark' ? 'night' : 'paper') : chosen);
    });

    // The aids that are on, and the language they read in.
    effect(() => {
      const p = this.prefs.prefs();
      const language = this.project.project()?.meta.language ?? 'fr';
      untracked(() => {
        this.controller.setLanguage(language);
        this.controller.setAssist({ repetitions: p.repetitions, weakWords: p.weakWords, tips: p.tips });
      });
    });
    effect(() => {
      const analysis = this.controller.analysis();
      untracked(() => {
        this.repetitions.set(analysis?.repetitions.slice(0, 30) ?? []);
        this.weak.set({
          adverbs: analysis?.weakWords.filter((w) => w.kind === 'adverb').length ?? 0,
          fillers: analysis?.weakWords.filter((w) => w.kind === 'filler').length ?? 0,
        });
        this.tips.set((analysis?.tips ?? []).filter((t) => !this.dismissedTips().has(t.id)));
      });
    });

    // The open comments of the reviewers on the text shown, read again when the project changes.
    effect(() => {
      const id = this.writing.activeId();
      this.project.revision();
      untracked(() => void this.refreshReviews(id));
    });

    // The margin follows the notes at the height of their reference.
    effect(() => {
      this.controller.margin();
      this.prefs.prefs();
      untracked(() => this.layoutSoon.call());
    });
    // A note that was just added takes the focus (keyboard first).
    effect(() => {
      const key = this.controller.focusKey();
      if (key) {
        untracked(() => this.focusMarginField(key));
      }
    });
    effect(() => {
      const dialog = this.writing.dialog();
      untracked(() => {
        if (dialog === 'create-sheet') this.newTitle.set(this.writing.dialogText());
      });
    });
    effect(() => {
      // A project change, a renamed text or a save changes the plan and the counts.
      this.project.revision();
      this.writing.saveState();
      this.writing.activeId();
      untracked(() => void this.refreshProgress());
    });

    afterNextRender(() => {
      const sheet = this.pageSheet()?.nativeElement;
      if (sheet && typeof ResizeObserver !== 'undefined') {
        new ResizeObserver(() => this.layoutSoon.call()).observe(sheet);
      }
    });
  }

  ngOnDestroy(): void {
    this.layoutSoon.cancel();
    this.saver.cancel();
    const current = this.current;
    const body = this.dirty && current ? this.controller.serialize() : null;
    this.writing.controller.set(null);
    this.writing.hooks = null;
    this.controller.destroy();
    if (current) {
      // Leaving the space leaves the text: save what is pending, then record the version (D72).
      this.chain = this.chain.then(async () => {
        if (body !== null) await this.writing.save(current, body);
        await this.writing.leave(current);
      });
    }
  }

  // ---------- loading and saving ----------

  private async show(id: string | null): Promise<void> {
    const token = ++this.loadToken;
    this.loaded.set(false);
    const previous = this.current;
    if (previous && previous !== id) {
      await this.leaveCurrent(previous);
    }
    if (token !== this.loadToken) return;
    this.current = id;
    this.dismissedTips.set(new Set());
    if (!id) {
      this.controller.clear();
      this.title.set('');
      this.panel.clearAutomatic();
      return;
    }
    const text = await this.writing.getText(id);
    if (token !== this.loadToken) return;
    if (!text) {
      this.writing.close(id);
      return;
    }
    const profile = await this.loadProfile();
    if (token !== this.loadToken) return;
    this.controller.setProfile(profile);
    this.controller.load(text.body);
    this.dirty = false;
    this.title.set(text.title);
    this.writing.rename(id, text.title);
    this.writing.saveState.set('idle');
    void this.writing.showContext(id, this.controller.linkedSheetIds());
    this.controller.focus();
    // The editor takes the focus on the next frame: it is ready only then, or it would steal what is typed elsewhere.
    requestAnimationFrame(() => {
      if (token === this.loadToken) this.loaded.set(true);
    });
  }

  private async leaveCurrent(id: string): Promise<void> {
    this.saver.cancel();
    await this.flush();
    await this.chain;
    await this.writing.leave(id);
  }

  /** Saves the current text if it changed. Saves never overlap, so the last write is the last edit. */
  async flush(): Promise<void> {
    const id = this.current;
    if (!id || !this.dirty) {
      await this.chain;
      return;
    }
    this.dirty = false;
    const body = this.controller.serialize();
    this.chain = this.chain.then(() => this.writing.save(id, body));
    await this.chain;
  }

  private async loadProfile(): Promise<TypographyProfile | null> {
    const result = await this.notifier.attempt(() => this.api.getProjectProfile());
    return result?.profile ?? null;
  }

  /** Reloads the text from the project after something rewrote it (reapplied profile, restored version). */
  async reload(): Promise<void> {
    const id = this.current;
    if (!id) return;
    const text = await this.writing.getText(id);
    if (text && id === this.current) {
      this.controller.load(text.body);
      this.dirty = false;
    }
  }

  // ---------- the page ----------

  protected fontStack(): string {
    const font = EDITOR_FONTS.find((f) => f.id === this.prefs.prefs().font) ?? EDITOR_FONTS[0];
    return `${font.stack}, system-ui, sans-serif`;
  }

  private async refreshReviews(id: string | null): Promise<void> {
    if (!id || !this.project.isOpen()) {
      this.controller.setReviewComments([]);
      return;
    }
    const items = await this.notifier.attempt(() => this.api.listFeedback({ textId: id, type: 'comment', status: 'open' }));
    if (!items || id !== this.writing.activeId()) return;
    this.controller.setReviewComments(
      items.map((i) => ({ id: i.id, author: i.person ?? i.author, anchor: i.anchor ?? '', text: i.text ?? '', replies: i.replies })),
    );
  }

  protected async resolveReview(id: string): Promise<void> {
    const done = await this.notifier.attempt(async () => {
      await this.api.resolveFeedback(id);
      return true;
    });
    if (done) this.project.touch();
  }

  /** Shows the item in the Retours space, where it can be answered. */
  protected async openReview(id: string): Promise<void> {
    this.feedback.filter.set({});
    this.feedback.select(id);
    await this.router.navigate(['/feedback']);
  }

  private async refreshProgress(): Promise<void> {
    if (!this.project.isOpen()) return;
    const view = await this.notifier.attempt(() => this.api.getProgress());
    if (view) this.progress.set(view);
  }

  protected openText(id: string): void {
    void this.writing.open(id);
  }

  protected toggleOutline(): void {
    this.prefs.set({ assistOpen: false, appearanceOpen: false, outlineOpen: this.sidePanel() !== 'outline' });
  }

  protected askRemoval(removal: TextRemoval): void {
    this.removal.set(removal);
    this.confirmRemoval().open(removal.anchor);
  }

  protected async removeText(): Promise<void> {
    const removal = this.removal();
    this.confirmRemoval().close();
    if (removal) await this.writing.remove(removal.id, this.successorOf(removal.id));
  }

  /** The text to go to once `id` is gone: the next one in narrative order, else the previous one. */
  private successorOf(id: string): OpenTab | null {
    const texts = this.groups().flatMap((g) => g.texts);
    const index = texts.findIndex((t) => t.id === id);
    const found = index < 0 ? undefined : (texts[index + 1] ?? texts[index - 1]);
    return found ? { id: found.id, title: found.title } : null;
  }

  protected openLink(): void {
    this.writing.dialogText.set(this.controller.selectedText());
    this.writing.dialog.set('link');
  }

  protected async renameText(raw: string): Promise<void> {
    const id = this.current;
    const value = raw.trim();
    if (!id) return;
    const updated = await this.notifier.attempt(() => this.api.updateText(id, { title: value }));
    if (updated) {
      this.title.set(updated.title);
      this.writing.rename(id, updated.title);
      this.project.touch();
    }
  }

  /** No preventDefault: the shell only hears of a right click the page left alone, and knows about misspellings. */
  protected rememberMenuPlace(event: MouseEvent): void {
    this.menuPlace = { x: event.clientX, y: event.clientY };
  }

  /** The menu of the actions, unless the click was on a misspelled word (that one has its own menu). */
  private openMenu(request: ContextMenuRequest): void {
    this.menu.set(request.word ? null : this.menuPlace);
    this.menuPlace = null;
  }

  protected runCommand(id: string): void {
    this.menu.set(null);
    void this.registry.run(id);
  }

  protected onEditorClick(event: MouseEvent): void {
    const anchor = (event.target as HTMLElement).closest?.('a');
    const id = sheetIdOfHref(anchor?.getAttribute('href'));
    if (id && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      this.panel.open(id);
    }
  }

  // ---------- margin ----------

  protected onMarginInput(item: MarginItem, event: Event): void {
    if (item.kind !== 'comment') {
      this.controller.setNoteText(item.id, (event.target as HTMLInputElement).value);
    }
    // the card grows with its text: the ones below move down
    this.layoutSoon.call();
  }

  protected onMarginChange(item: MarginItem, event: Event): void {
    if (item.kind === 'comment' && item.range) {
      this.controller.setCommentText(item.range, (event.target as HTMLInputElement).value);
    }
  }

  protected convert(item: MarginItem): void {
    this.controller.setNoteKind(item.id, item.kind === 'footnote' ? 'author' : ('footnote' satisfies NoteKind));
  }

  protected removeItem(item: MarginItem): void {
    if (item.kind === 'comment' && item.range) this.controller.removeComment(item.range);
    else this.controller.removeNote(item.id);
  }

  /** Puts the cursor in the margin field of a new note. The field is drawn after the note exists: try again shortly. */
  private focusMarginField(key: string, attempt = 0): void {
    setTimeout(() => {
      const field = this.pageSheet()?.nativeElement.querySelector<HTMLTextAreaElement>(`textarea[data-key="${key}"]`);
      if (field) {
        field.focus();
        this.controller.focusKey.set(null);
      } else if (attempt < 5) {
        this.focusMarginField(key, attempt + 1);
      }
    }, attempt === 0 ? 0 : 20);
  }

  /** Places each entry at the height of its reference, pushing down on collisions. */
  layoutMargin(): void {
    const sheet = this.pageSheet()?.nativeElement;
    if (!sheet) return;
    try {
      const base = sheet.getBoundingClientRect().top;
      const placed = new Map<string, number>();
      let floor = 0;
      for (const item of this.controller.margin()) {
        const top = Math.max(this.controller.editor.view.coordsAtPos(item.pos).top - base, floor);
        if (!Number.isFinite(top)) throw new Error('no layout');
        placed.set(item.key, top);
        const card = sheet.querySelector<HTMLElement>(`[data-entry="${item.key}"]`);
        floor = top + (card?.offsetHeight ?? 0) + CARD_GAP;
      }
      this.tops.set(placed);
    } catch {
      // No layout engine (unit tests): the entries stay in the flow of the margin.
      this.tops.set(new Map());
    }
  }

  // ---------- writing aids ----------

  protected goToRepetition(key: string): void {
    const rep = this.controller.analysis()?.repetitions.find((r) => r.key === key);
    if (!rep) return;
    const next = ((this.repetitionCursor.get(key) ?? -1) + 1) % rep.occurrences.length;
    this.repetitionCursor.set(key, next);
    const o = rep.occurrences[next]!;
    const range = this.controller.occurrenceRange(o.start, o.end);
    if (range) this.controller.jumpTo(range.from, range.to);
  }

  protected dismissTip(id: string): void {
    this.dismissedTips.update((s) => new Set([...s, id]));
    this.tips.update((list) => list.filter((t) => t.id !== id));
  }

  // ---------- sheets (D70) ----------

  protected linkResults(): readonly { id: string; title: string; type: string }[] {
    const needle = fold(this.linkQuery()).trim();
    return this.bible
      .sheets()
      .filter((s) => needle === '' || fold(s.title).includes(needle))
      .slice(0, 12);
  }

  protected chooseSheet(sheetId: string): void {
    const label = this.bible.byId().get(sheetId)?.title;
    this.controller.linkSheet(sheetId, label);
    this.panel.open(sheetId);
    this.closeDialog();
  }

  protected openCreate(): void {
    this.writing.dialog.set('create-sheet');
  }

  protected async createSheet(event: Event): Promise<void> {
    event.preventDefault();
    const title = this.newTitle().trim();
    const sheet = await this.bible.create({ type: this.newType(), ...(title === '' ? {} : { title }) });
    if (!sheet) return;
    this.controller.linkSheet(sheet.id, sheet.title);
    this.panel.open(sheet.id);
    this.project.touch();
    this.notifier.info('writing.sheet.created', { title: sheet.title || this.transloco.translate('sheet.untitled') });
    this.closeDialog();
  }

  protected closeDialog(): void {
    this.writing.dialog.set(null);
    this.linkQuery.set('');
    this.controller.focus();
  }

  // ---------- small helpers for the template ----------

  protected text(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  /** A typed size or line spacing: kept within its range, and the field shows what was kept. */
  protected typeNumber(key: 'size' | 'lineHeight', event: Event): void {
    const field = event.target as HTMLInputElement;
    if (field.value.trim() !== '') {
      this.prefs.set({ [key]: Number(field.value) });
    }
    field.value = String(this.prefs.prefs()[key]);
  }

  protected num(event: Event): number {
    return Number((event.target as HTMLInputElement).value);
  }
}
