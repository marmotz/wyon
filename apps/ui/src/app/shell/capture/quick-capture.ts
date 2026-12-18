import { Component, ElementRef, effect, inject, signal, viewChild } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { SHEET_TYPES, type SheetType } from '@wyon/core';
import { SHEET_TYPE_ICONS } from '../../bible/sheet-type-icons';
import { NAV_ICONS } from '../nav-icons';
import { CaptureService } from './capture.service';

@Component({
  selector: 'wyon-quick-capture',
  imports: [TranslocoPipe],
  template: `
    @if (capture.isOpen()) {
      <div class="overlay" (click)="capture.close()" data-testid="capture-overlay">
        <div
          class="dialog capture"
          role="dialog"
          aria-modal="true"
          [attr.aria-label]="'capture.title' | transloco"
          (click)="$event.stopPropagation()"
        >
          <h2 class="capture-title" data-testid="capture-title">{{ 'capture.title' | transloco }}</h2>
          <p class="capture-intro muted" data-testid="capture-intro">{{ 'capture.intro' | transloco }}</p>
          <textarea
            #area
            class="capture-area"
            [attr.aria-label]="'capture.title' | transloco"
            [value]="capture.body()"
            (input)="onInput($event)"
            (keydown)="onKey($event)"
            data-testid="capture-area"
          ></textarea>
          <h3 class="kind-heading" data-testid="capture-classify-heading">{{ 'capture.classify-as' | transloco }}</h3>
          <div class="kind-cards" role="group" [attr.aria-label]="'capture.classify-as' | transloco">
            <button type="button" class="kind-card" [attr.aria-pressed]="capture.kind() === 'text'" (click)="capture.setKind('text')" data-testid="capture-kind-text">
              <svg class="kind-icon" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="textIcon" /></svg>
              <span class="kind-label"><strong>{{ 'capture.kind.text' | transloco }}</strong></span>
            </button>
            <div class="kind-sheet" (keydown.escape)="onMenuEscape($event)" (focusout)="onMenuFocusOut($event)">
              <button type="button" class="kind-card" [attr.aria-pressed]="capture.kind() === 'sheet'" (click)="capture.setKind('sheet')" data-testid="capture-kind-sheet">
                <svg class="kind-icon" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="sheetIcon" /></svg>
                <span class="kind-label">
                  <strong>{{ 'capture.kind.sheet' | transloco }}</strong>
                  <span class="kind-type" data-testid="capture-sheet-type">{{ 'sheet.type.' + capture.sheetType() | transloco }}</span>
                </span>
              </button>
              <button
                type="button"
                class="kind-chevron"
                aria-haspopup="listbox"
                [attr.aria-expanded]="menuOpen()"
                [attr.aria-label]="'sheet.type-label' | transloco"
                (click)="menuOpen.set(!menuOpen())"
                data-testid="create-type"
              >
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
              </button>
              @if (menuOpen()) {
                <ul class="plain type-select-list" role="listbox" [attr.aria-label]="'sheet.type-label' | transloco">
                  @for (type of types; track type) {
                    <li role="option" [attr.aria-selected]="type === capture.sheetType()">
                      <button type="button" class="btn ghost" (click)="pickType(type)" [attr.data-testid]="'create-type-' + type">
                        <svg class="nav-icon" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="typeIcons[type]" /></svg>
                        {{ 'sheet.type.' + type | transloco }}
                      </button>
                    </li>
                  }
                </ul>
              }
            </div>
          </div>
          <div class="row">
            <span class="muted small grow" role="status" data-testid="capture-status">
              @if (capture.saving()) {
                {{ 'capture.saving' | transloco }}
              } @else if (capture.kind() === 'sheet') {
                {{ 'capture.goes-to.sheet' | transloco: { type: 'sheet.type.' + capture.sheetType() | transloco } }}
              } @else {
                {{ 'capture.goes-to.text' | transloco }}
              }
            </span>
            <button type="button" class="btn primary" (click)="capture.close()" data-testid="capture-done">
              {{ 'capture.done' | transloco }} <kbd data-testid="capture-done-shortcut">{{ 'capture.done-shortcut' | transloco }}</kbd>
            </button>
          </div>
        </div>
      </div>
    }
  `,
  styles: `
    .capture { padding: 1.5rem 1.75rem; }
    .capture-title { margin: 0 0 0.5rem; }
    .capture-intro { margin: 0 0 1rem; line-height: 1.5; }
    .kind-heading { margin: 1.1rem 0 0; font-size: 1rem; }
    /* Two big choices, half the width each, sized like the quick-access cards of the project home. */
    .kind-cards { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.75rem; margin: 0.75rem 0 1rem; }
    .kind-sheet { position: relative; }
    .kind-card { display: flex; align-items: center; gap: 0.75rem; width: 100%; min-height: 6.8rem; box-sizing: border-box; padding: 1rem 3.2rem 1rem 1.25rem; background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); color: var(--text); font: inherit; font-weight: 600; text-align: left; cursor: pointer; }
    .kind-cards > .kind-card { padding-right: 1.25rem; }
    .kind-card:hover { border-color: color-mix(in srgb, var(--accent) 45%, var(--border)); }
    /* Selected: an accent border and a barely visible tint; the text keeps its colour, only the icon takes the accent. */
    .kind-card[aria-pressed='true'] { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 7%, var(--surface)); box-shadow: 0 0 0 1px var(--accent); }
    .kind-card[aria-pressed='true'] .kind-icon { color: var(--accent); }
    .kind-icon { width: 2.8rem; height: 2.8rem; flex: none; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
    .kind-label { display: flex; flex-direction: column; gap: 0.1rem; min-width: 0; }
    .kind-type { font-size: 0.85rem; font-weight: 400; opacity: 0.85; }
    .kind-chevron { position: absolute; top: 0.4rem; right: 0.4rem; bottom: 0.4rem; width: 2.4rem; display: grid; place-items: center; padding: 0; border: 0; border-radius: calc(var(--radius) - 2px); background: transparent; color: inherit; cursor: pointer; }
    .kind-chevron:hover { background: color-mix(in srgb, var(--accent) 14%, transparent); }
    .kind-chevron svg { width: 1.2rem; height: 1.2rem; fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; }
    .kind-sheet .type-select-list { right: 0; left: 0; }
  `,
})
export class QuickCapture {
  protected readonly capture = inject(CaptureService);
  protected readonly types = SHEET_TYPES;
  protected readonly typeIcons = SHEET_TYPE_ICONS;
  protected readonly textIcon = 'M4 6h16M4 12h16M4 18h10';
  protected readonly sheetIcon = NAV_ICONS['bible'] ?? '';
  protected readonly menuOpen = signal(false);
  private readonly area = viewChild<ElementRef<HTMLTextAreaElement>>('area');

  constructor() {
    effect(() => {
      if (this.capture.isOpen()) {
        queueMicrotask(() => this.area()?.nativeElement.focus());
      }
    });
  }

  protected pickType(type: SheetType): void {
    this.capture.setSheetType(type);
    this.capture.setKind('sheet');
    this.menuOpen.set(false);
  }

  /** Escape closes the type menu only; the capture itself stays open. */
  protected onMenuEscape(event: Event): void {
    if (this.menuOpen()) {
      event.stopPropagation();
      this.menuOpen.set(false);
    }
  }

  protected onMenuFocusOut(event: FocusEvent): void {
    const host = event.currentTarget as HTMLElement;
    if (!host.contains(event.relatedTarget as Node | null)) {
      this.menuOpen.set(false);
    }
  }

  protected onInput(event: Event): void {
    this.capture.edit((event.target as HTMLTextAreaElement).value);
  }

  protected onKey(event: KeyboardEvent): void {
    if (event.key === 'Escape' || (event.key === 'Enter' && (event.ctrlKey || event.metaKey))) {
      event.preventDefault();
      void this.capture.close();
    }
  }
}
