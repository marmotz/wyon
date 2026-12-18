import { Component, ElementRef, effect, inject, viewChild } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { SHEET_TYPES } from '@wyon/core';
import { TypeSelect } from '../../bible/type-select';
import { CaptureService } from './capture.service';

@Component({
  selector: 'wyon-quick-capture',
  imports: [TranslocoPipe, TypeSelect],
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
          <textarea
            #area
            class="capture-area"
            [attr.aria-label]="'capture.title' | transloco"
            [placeholder]="'capture.placeholder' | transloco"
            [value]="capture.body()"
            (input)="onInput($event)"
            (keydown)="onKey($event)"
            data-testid="capture-area"
          ></textarea>
          <div class="row wrap capture-kind" role="group" [attr.aria-label]="'capture.classify-as' | transloco">
            <button type="button" class="btn" [attr.aria-pressed]="capture.kind() === 'text'" (click)="capture.setKind('text')" data-testid="capture-kind-text">
              {{ 'capture.kind.text' | transloco }}
            </button>
            <button type="button" class="btn" [attr.aria-pressed]="capture.kind() === 'sheet'" (click)="capture.setKind('sheet')" data-testid="capture-kind-sheet">
              {{ 'capture.kind.sheet' | transloco }}
            </button>
            @if (capture.kind() === 'sheet') {
              <wyon-type-select [types]="types" [label]="'sheet.type-label' | transloco" [value]="capture.sheetType()" (valueChange)="capture.setSheetType($event)" />
            }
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
              {{ 'capture.done' | transloco }}
            </button>
          </div>
        </div>
      </div>
    }
  `,
})
export class QuickCapture {
  protected readonly capture = inject(CaptureService);
  protected readonly types = SHEET_TYPES;
  private readonly area = viewChild<ElementRef<HTMLTextAreaElement>>('area');

  constructor() {
    effect(() => {
      if (this.capture.isOpen()) {
        queueMicrotask(() => this.area()?.nativeElement.focus());
      }
    });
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
