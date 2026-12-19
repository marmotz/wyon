import { Component, ElementRef, afterNextRender, computed, effect, inject, input, signal, untracked, viewChild, type OnDestroy } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { SHEET_TYPES, type SheetType, type TextSummary, type TypographyProfile } from '@wyon/core';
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
import { fold } from '../shell/palette/command-palette';
import { SheetPanelService } from '../shell/panel/sheet-panel.service';
import { EditorController, type MarginItem } from './editor-controller';
import { EDITOR_FONTS, EDITOR_THEMES, EDITOR_WIDTHS, EditorPrefs, LINE_RANGE, SIZE_RANGE, type EditorTheme } from './editor-prefs';
import { sheetIdOfHref } from './format/editor-factory';
import type { NoteKind } from './format/note-syntax';
import { WritingService } from './writing.service';
import { Button } from '../shared/ui/button';

const SAVE_DELAY_MS = 800;
const CARD_GAP = 76;

/**
 * Writing space (writing.md): one text at a time, tabs to move between open texts, the sheet panel beside it,
 * notes and comments in the margin, the writing aids on the side. Everything can be done from the keyboard:
 * the commands are registered in `writing-commands.ts`.
 */
@Component({
  selector: 'wyon-writing',
  imports: [Button, TiptapEditorDirective, TranslocoPipe, Select, TypeSelect],
  host: { '(window:resize)': 'layoutMargin()', '(window:click)': 'menu.set(null)' },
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
      <div class="tabs" role="tablist" [attr.aria-label]="'writing.tabs' | transloco" data-testid="tabs">
        @for (tab of writing.tabs(); track tab.id) {
          <span class="tab" [class.active]="tab.id === writing.activeId()">
            <button
              type="button"
              role="tab"
              wyon-button variant="ghost" class="tab-label"
              [attr.aria-selected]="tab.id === writing.activeId()"
              (click)="writing.activate(tab.id)"
              data-testid="tab"
            >{{ tab.title || ('writing.untitled' | transloco) }}</button>
            <button
              type="button"
              wyon-button variant="ghost" class="tab-close"
              [attr.aria-label]="'writing.tab-close' | transloco: { title: tab.title || ('writing.untitled' | transloco) }"
              (click)="writing.close(tab.id)"
              data-testid="tab-close"
            >&times;</button>
          </span>
        }
        <button type="button" wyon-button variant="ghost" (click)="writing.newText()" data-testid="new-text">+ {{ 'writing.new-text' | transloco }}</button>
      </div>

      @if (writing.activeId(); as activeId) {
        <div class="writing-bar row wrap">
          <input
            #titleInput
            type="text"
            class="text-title grow"
            [attr.aria-label]="'writing.title-label' | transloco"
            [placeholder]="'writing.untitled' | transloco"
            [value]="title()"
            (change)="renameText($event)"
            (keydown.enter)="controller.focus()"
            data-testid="text-title"
          />
          <span class="muted" role="status" data-testid="word-count">{{ 'writing.words' | transloco: { count: controller.words() } }}</span>
          <span class="muted small" role="status" data-testid="save-state">{{ 'writing.save.' + writing.saveState() | transloco }}</span>
          <button type="button" wyon-button variant="ghost" [attr.aria-pressed]="prefs.prefs().assistOpen" (click)="prefs.set({ assistOpen: !prefs.prefs().assistOpen })" data-testid="assist-toggle">
            {{ 'writing.assist.title' | transloco }}
          </button>
          <button type="button" wyon-button variant="ghost" [attr.aria-pressed]="appearanceOpen()" (click)="appearanceOpen.set(!appearanceOpen())" data-testid="appearance-toggle">
            {{ 'writing.appearance.title' | transloco }}
          </button>
        </div>
      }

      @if (appearanceOpen()) {
        <div class="box appearance row wrap" role="group" [attr.aria-label]="'writing.appearance.title' | transloco" data-testid="appearance">
          <div class="field">
            <span>{{ 'writing.appearance.theme' | transloco }}</span>
            <wyon-select [label]="'writing.appearance.theme' | transloco" [options]="themeOptions()" [value]="prefs.prefs().theme" (picked)="prefs.set({ theme: $any($event) })" testId="pref-theme" />
          </div>
          <div class="field">
            <span>{{ 'writing.appearance.font' | transloco }}</span>
            <wyon-select [label]="'writing.appearance.font' | transloco" [options]="fontOptions" [value]="prefs.prefs().font" (picked)="prefs.set({ font: $any($event) })" testId="pref-font" />
          </div>
          <label>{{ 'writing.appearance.size' | transloco }}
            <input type="range" [min]="size.min" [max]="size.max" [step]="size.step" [value]="prefs.prefs().size" (input)="prefs.set({ size: num($event) })" data-testid="pref-size" />
          </label>
          <label>{{ 'writing.appearance.line' | transloco }}
            <input type="range" [min]="line.min" [max]="line.max" [step]="line.step" [value]="prefs.prefs().lineHeight" (input)="prefs.set({ lineHeight: num($event) })" data-testid="pref-line" />
          </label>
          <div class="field">
            <span>{{ 'writing.appearance.width' | transloco }}</span>
            <wyon-select [label]="'writing.appearance.width' | transloco" [options]="widthOptions()" [value]="prefs.prefs().width" (picked)="prefs.set({ width: $any($event) })" testId="pref-width" />
          </div>
          <label class="row">
            <input type="checkbox" [checked]="prefs.prefs().justify" (change)="prefs.set({ justify: checked($event) })" data-testid="pref-justify" />
            {{ 'writing.appearance.justify' | transloco }}
          </label>
        </div>
      }

      <div class="writing-body" [hidden]="!writing.activeId()">
        <div class="scroller" #scroller>
          <div class="page-sheet" #pageSheet>
            <tiptap-editor
              [editor]="controller.editor"
              class="editor"
              [attr.aria-label]="'writing.editor-label' | transloco"
              (contextmenu)="openMenu($event)"
              (click)="onEditorClick($event)"
              [attr.data-loaded]="loaded()"
              data-testid="editor"
            />
            <aside class="margin" [attr.aria-label]="'writing.margin' | transloco" data-testid="margin">
              @for (item of controller.margin(); track item.key) {
                <div
                  class="margin-item"
                  [class.placed]="tops().has(item.key)"
                  [style.top.px]="tops().get(item.key) ?? null"
                  [attr.data-kind]="item.kind"
                  [class.done]="item.done"
                  data-testid="margin-item"
                >
                  <div class="row">
                    <button type="button" wyon-button variant="link" (click)="controller.reveal(item)" [attr.aria-label]="'writing.note.go' | transloco" data-testid="margin-go">
                      <span class="note-icon" aria-hidden="true"></span> {{ 'writing.note.' + item.kind | transloco }} {{ item.n }}
                    </button>
                    <span class="grow"></span>
                    @if (item.kind !== 'footnote' && item.kind !== 'comment') {
                      <label class="row small">
                        <input type="checkbox" [checked]="item.done" (change)="controller.toggleNoteDone(item.id)" data-testid="margin-done" />
                        {{ 'writing.note.done' | transloco }}
                      </label>
                    }
                    @if (item.kind === 'footnote' || item.kind === 'author') {
                      <button type="button" wyon-button variant="ghost" class="small" (click)="convert(item)" data-testid="margin-convert">
                        {{ (item.kind === 'footnote' ? 'writing.note.to-author' : 'writing.note.to-footnote') | transloco }}
                      </button>
                    }
                    <button type="button" wyon-button variant="ghost" class="small" (click)="removeItem(item)" [attr.aria-label]="'writing.note.remove' | transloco" data-testid="margin-remove">&times;</button>
                  </div>
                  <input
                    type="text"
                    class="margin-text"
                    [attr.data-key]="item.key"
                    [attr.aria-label]="'writing.note.text-label' | transloco"
                    [value]="item.text"
                    (input)="onMarginInput(item, $event)"
                    (change)="onMarginChange(item, $event)"
                    (keydown.escape)="controller.focus()"
                    data-testid="margin-text"
                  />
                </div>
              }
            </aside>
          </div>
        </div>

        @if (prefs.prefs().assistOpen) {
          <aside class="assist" [attr.aria-label]="'writing.assist.title' | transloco" data-testid="assist">
            <h2>{{ 'writing.assist.title' | transloco }}</h2>
            <div class="column">
              <label class="row"><input type="checkbox" [checked]="prefs.prefs().repetitions" (change)="prefs.set({ repetitions: checked($event) })" data-testid="assist-repetitions" /> {{ 'writing.assist.repetitions' | transloco }}</label>
              <label class="row"><input type="checkbox" [checked]="prefs.prefs().weakWords" (change)="prefs.set({ weakWords: checked($event) })" data-testid="assist-weak" /> {{ 'writing.assist.weak' | transloco }}</label>
              <label class="row"><input type="checkbox" [checked]="prefs.prefs().tips" (change)="prefs.set({ tips: checked($event) })" data-testid="assist-tips" /> {{ 'writing.assist.tips' | transloco }}</label>
            </div>
            @if (prefs.prefs().repetitions) {
              <h3>{{ 'writing.assist.repetitions' | transloco }}</h3>
              <ul class="plain" data-testid="repetitions">
                @for (rep of repetitions(); track rep.key) {
                  <li>
                    <button type="button" wyon-button variant="link" (click)="goToRepetition(rep.key)" data-testid="repetition">
                      {{ rep.key }} <span class="muted small">{{ 'writing.assist.times' | transloco: { count: rep.occurrences.length } }}</span>
                    </button>
                  </li>
                } @empty {
                  <li class="muted small" data-testid="repetitions-empty">{{ 'writing.assist.none' | transloco }}</li>
                }
              </ul>
            }
            @if (prefs.prefs().weakWords) {
              <h3>{{ 'writing.assist.weak' | transloco }}</h3>
              <p class="small" data-testid="weak-summary">{{ 'writing.assist.weak-count' | transloco: { adverbs: weak().adverbs, fillers: weak().fillers } }}</p>
            }
            @if (prefs.prefs().tips) {
              <h3>{{ 'writing.assist.tips' | transloco }}</h3>
              <ul class="plain" data-testid="tips">
                @for (tip of tips(); track tip.id) {
                  <li class="box tip" data-testid="tip">
                    <strong>{{ 'tip.' + tip.id + '.title' | transloco }}</strong>
                    <p class="small">{{ 'tip.' + tip.id + '.body' | transloco }}</p>
                    <button type="button" wyon-button variant="ghost" class="small" (click)="dismissTip(tip.id)" data-testid="tip-dismiss">{{ 'writing.assist.dismiss' | transloco }}</button>
                  </li>
                } @empty {
                  <li class="muted small" data-testid="tips-empty">{{ 'writing.assist.no-tip' | transloco }}</li>
                }
              </ul>
            }
          </aside>
        }
      </div>

      @if (!writing.activeId()) {
        <div class="page" data-testid="writing-empty">
          <h1>{{ 'nav.writing' | transloco }}</h1>
          <p class="muted">{{ 'writing.empty' | transloco }}</p>
          <button type="button" wyon-button variant="primary" (click)="writing.newText()" data-testid="empty-new">{{ 'writing.new-text' | transloco }}</button>
          <h2>{{ 'writing.choose' | transloco }}</h2>
          <ul class="plain list" data-testid="text-choices">
            @for (text of texts(); track text.id) {
              <li>
                <button type="button" wyon-button variant="link" (click)="writing.open(text.id, text.title)" data-testid="text-choice">{{ text.title || ('writing.untitled' | transloco) }}</button>
              </li>
            }
          </ul>
        </div>
      }

      @if (menu(); as m) {
        <div class="context-menu box" role="menu" [style.left.px]="m.x" [style.top.px]="m.y" data-testid="context-menu">
          @for (entry of menuEntries; track entry.id) {
            <button type="button" role="menuitem" wyon-button variant="ghost" left block (click)="runCommand(entry.id)" data-testid="menu-entry">{{ entry.labelKey | transloco }}</button>
          }
        </div>
      }

      @if (writing.dialog() === 'link') {
        <div class="overlay" (click)="closeDialog()" data-testid="link-overlay">
          <div class="dialog" role="dialog" aria-modal="true" [attr.aria-label]="'writing.link.title' | transloco" (click)="$event.stopPropagation()">
            <h2>{{ 'writing.link.title' | transloco }}</h2>
            <input
              #linkSearch
              type="text"
              role="combobox"
              aria-expanded="true"
              [attr.aria-label]="'writing.link.search' | transloco"
              [placeholder]="'writing.link.search' | transloco"
              [value]="linkQuery()"
              (input)="linkQuery.set(text($event)); linkActive.set(0)"
              (keydown)="onLinkKey($event)"
              data-testid="link-search"
            />
            <ul class="palette-results" role="listbox">
              @for (sheet of linkResults(); track sheet.id; let i = $index) {
                <li role="option" [class.active]="i === linkActive()" [attr.aria-selected]="i === linkActive()" (click)="chooseSheet(sheet.id)" data-testid="link-result">
                  <span class="grow">{{ sheet.title || ('sheet.untitled' | transloco) }}</span>
                  <span class="muted small">{{ 'sheet.type.' + sheet.type | transloco }}</span>
                </li>
              } @empty {
                <li class="muted" data-testid="link-empty">{{ 'writing.link.none' | transloco }}</li>
              }
            </ul>
            <div class="row">
              <button type="button" wyon-button (click)="openCreate()" data-testid="link-create">{{ 'writing.sheet.create-title' | transloco }}</button>
              <span class="grow"></span>
              <button type="button" wyon-button variant="ghost" (click)="closeDialog()">{{ 'common.cancel' | transloco }}</button>
            </div>
          </div>
        </div>
      }

      @if (writing.dialog() === 'create-sheet') {
        <div class="overlay" (click)="closeDialog()" data-testid="create-overlay">
          <form class="dialog" role="dialog" aria-modal="true" [attr.aria-label]="'writing.sheet.create-title' | transloco" (click)="$event.stopPropagation()" (submit)="createSheet($event)">
            <h2>{{ 'writing.sheet.create-title' | transloco }}</h2>
            <div class="row wrap">
              <wyon-type-select #typeSelect [types]="sheetTypes" [label]="'sheet.type-label' | transloco" [(value)]="newType" testId="new-sheet-type" />
              <input type="text" class="grow" [attr.aria-label]="'sheet.title' | transloco" [value]="newTitle()" (input)="newTitle.set(text($event))" data-testid="new-sheet-title" />
            </div>
            <div class="row">
              <button type="submit" wyon-button variant="primary" data-testid="new-sheet-submit">{{ 'sheet.create' | transloco }}</button>
              <button type="button" wyon-button variant="ghost" (click)="closeDialog()">{{ 'common.cancel' | transloco }}</button>
            </div>
          </form>
        </div>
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
  private readonly uiPrefs = inject(UiPrefs);
  private readonly registry = inject(CommandRegistry);
  private readonly transloco = inject(TranslocoService);

  private readonly lang = toSignal(this.transloco.langChanges$);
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
  /** True once the body of the open text is in the editor: what was typed before would be replaced by it. */
  protected readonly loaded = signal(false);
  protected readonly texts = signal<readonly TextSummary[]>([]);
  protected readonly appearanceOpen = signal(false);
  protected readonly menu = signal<{ x: number; y: number } | null>(null);
  protected readonly tops = signal<ReadonlyMap<string, number>>(new Map());
  protected readonly dismissedTips = signal<ReadonlySet<string>>(new Set());
  protected readonly linkQuery = signal('');
  protected readonly linkActive = signal(0);
  protected readonly newType = signal<SheetType>('character');
  protected readonly newTitle = signal('');

  protected readonly controller: EditorController = new EditorController({
    onEdit: () => {
      this.dirty = true;
      this.saver.call();
    },
  });

  private readonly pageSheet = viewChild<ElementRef<HTMLElement>>('pageSheet');
  private readonly linkSearch = viewChild<ElementRef<HTMLInputElement>>('linkSearch');
  private readonly typeSelect = viewChild('typeSelect', { read: ElementRef });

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
        // The window is drawn after this effect: wait for it before focusing its field.
        setTimeout(() => {
          if (dialog === 'link') this.linkSearch()?.nativeElement.focus();
          else if (dialog === 'create-sheet') this.typeSelect()?.nativeElement.querySelector('[data-testid="new-sheet-type"]')?.focus();
        });
      });
    });
    effect(() => {
      // A project change or a renamed text refreshes the list shown when nothing is open.
      this.project.revision();
      untracked(() => void this.writing.listTexts().then((list) => this.texts.set(list)));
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
    this.loaded.set(true);
    this.dirty = false;
    this.title.set(text.title);
    this.writing.rename(id, text.title);
    this.writing.saveState.set('idle');
    void this.writing.showContext(id, this.controller.linkedSheetIds());
    this.controller.focus();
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

  protected async renameText(event: Event): Promise<void> {
    const id = this.current;
    const value = (event.target as HTMLInputElement).value.trim();
    if (!id) return;
    const updated = await this.notifier.attempt(() => this.api.updateText(id, { title: value }));
    if (updated) {
      this.title.set(updated.title);
      this.writing.rename(id, updated.title);
      this.project.touch();
    }
  }

  protected openMenu(event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.menu.set({ x: event.clientX, y: event.clientY });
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
      const field = this.pageSheet()?.nativeElement.querySelector<HTMLInputElement>(`input[data-key="${key}"]`);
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
        floor = top + CARD_GAP;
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

  protected onLinkKey(event: KeyboardEvent): void {
    const count = this.linkResults().length;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      this.linkActive.update((i) => (count === 0 ? 0 : (i + 1) % count));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      this.linkActive.update((i) => (count === 0 ? 0 : (i - 1 + count) % count));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const hit = this.linkResults()[this.linkActive()];
      if (hit) this.chooseSheet(hit.id);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      this.closeDialog();
    }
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
    this.linkActive.set(0);
    this.controller.focus();
  }

  // ---------- small helpers for the template ----------

  protected text(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  protected num(event: Event): number {
    return Number((event.target as HTMLInputElement).value);
  }

  protected checked(event: Event): boolean {
    return (event.target as HTMLInputElement).checked;
  }
}
