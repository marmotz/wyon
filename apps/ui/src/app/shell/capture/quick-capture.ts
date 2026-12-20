import { formatCombo } from '../../core/commands/combo';
import { Component, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { SHEET_TYPES, type SheetType } from '@wyon/core';
import { TypeSelect } from '../../shared/ui/type-select';
import { NAV_ICONS } from '../nav-icons';
import { Dialog } from '../../shared/ui/dialog';
import { CaptureService } from './capture.service';
import { Button } from '../../shared/ui/button';
import { Card } from '../../shared/ui/card';
import { Icon } from '../../shared/ui/icon';

@Component({
  selector: 'wyon-quick-capture',
  imports: [Icon, Card, Button, Dialog, TranslocoPipe, TypeSelect],
  template: `
    @if (capture.isOpen()) {
      <wyon-dialog [label]="'capture.title' | transloco" testId="capture-overlay" (closed)="capture.close()">
          <h2 class="capture-title" data-testid="capture-title">{{ 'capture.title' | transloco }}</h2>
          <p class="capture-intro muted" data-testid="capture-intro">{{ 'capture.intro' | transloco }}</p>
          <textarea
            data-autofocus
            class="capture-area"
            [attr.aria-label]="'capture.title' | transloco"
            [value]="capture.body()"
            (input)="onInput($event)"
            (keydown)="onKey($event)"
            data-testid="capture-area"
          ></textarea>
          <h3 class="kind-heading" data-testid="capture-classify-heading">{{ 'capture.classify-as' | transloco }}</h3>
          <div class="kind-cards" role="group" [attr.aria-label]="'capture.classify-as' | transloco">
            <button type="button" wyon-card variant="interactive" class="kind-card" [attr.aria-pressed]="capture.kind() === 'text'" (click)="capture.setKind('text')" data-testid="capture-kind-text">
              <svg wyon-icon class="kind-icon" [d]="textIcon"></svg>
              <span class="kind-label"><strong>{{ 'capture.kind.text' | transloco }}</strong></span>
            </button>
            <div #kindSheet class="kind-sheet">
              <button type="button" wyon-card variant="interactive" class="kind-card" [attr.aria-pressed]="capture.kind() === 'sheet'" (click)="capture.setKind('sheet')" data-testid="capture-kind-sheet">
                <svg wyon-icon class="kind-icon" [d]="sheetIcon"></svg>
                <span class="kind-label">
                  <strong>{{ 'capture.kind.sheet' | transloco }}</strong>
                  <span class="kind-type" data-testid="capture-sheet-type">{{ 'sheet.type.' + capture.sheetType() | transloco }}</span>
                </span>
              </button>
              <wyon-type-select
                class="kind-chevron"
                [bare]="true"
                [anchor]="kindSheet"
                [types]="types"
                [label]="'sheet.type-label' | transloco"
                testId="create-type"
                [value]="capture.sheetType()"
                (valueChange)="pickType($event)"
              />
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
            <button type="button" wyon-button variant="primary" (click)="capture.close()" data-testid="capture-done">
              {{ 'capture.done' | transloco }} <kbd data-testid="capture-done-shortcut">{{ 'capture.done-shortcut' | transloco: { mod: modKey } }}</kbd>
            </button>
          </div>
      </wyon-dialog>
    }
  `,
  styles: `
    .capture-title { margin: 0 0 0.5rem; }
    .capture-intro { margin: 0 0 1rem; line-height: 1.5; }
    .kind-heading { margin: 1.1rem 0 0; font-size: 1rem; }
    /* Two big choices, half the width each, sized like the quick-access cards of the project home. */
    .kind-cards { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.75rem; margin: 0.75rem 0 1rem; }
    .kind-sheet { position: relative; }
    button.kind-card { width: 100%; padding-right: 3.2rem; font: inherit; font-weight: 600; text-align: left; }
    .kind-cards > .kind-card { padding-right: 1.25rem; }
    .kind-card:hover { border-color: color-mix(in srgb, var(--accent) 45%, var(--border)); }
    /* Selected: an accent border and a barely visible tint; the text keeps its colour, only the icon takes the accent. */
    .kind-card[aria-pressed='true'] { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 7%, var(--surface)); box-shadow: 0 0 0 1px var(--accent); }
    .kind-card[aria-pressed='true'] .kind-icon { color: var(--accent); }
    .kind-icon { width: 2.8rem; height: 2.8rem; flex: none; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
    .kind-label { display: flex; flex-direction: column; gap: 0.1rem; min-width: 0; }
    .kind-type { font-size: 0.85rem; font-weight: 400; opacity: 0.85; }
    .kind-chevron { position: absolute; top: 50%; right: 0.4rem; transform: translateY(-50%); }
  `,
})
export class QuickCapture {
  protected readonly modKey = formatCombo('Mod');
  protected readonly capture = inject(CaptureService);
  protected readonly types = SHEET_TYPES;
  protected readonly textIcon = 'M4 6h16M4 12h16M4 18h10';
  protected readonly sheetIcon = NAV_ICONS['bible'] ?? '';
  protected pickType(type: SheetType): void {
    this.capture.setSheetType(type);
    this.capture.setKind('sheet');
  }

  protected onInput(event: Event): void {
    this.capture.edit((event.target as HTMLTextAreaElement).value);
  }

  protected onKey(event: KeyboardEvent): void {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      void this.capture.close();
    }
  }
}
